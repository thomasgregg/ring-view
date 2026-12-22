import { mdiMicrophone, mdiMicrophoneOff, mdiPlay } from "@mdi/js";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { customElement, property, state } from "lit/decorators.js";
import { actionLabels, localize } from "../localize";
import type { FitMode, HomeAssistant } from "../types";
import {
  aspectRatioFromMedia,
  aspectRatiosMatch,
  mediaAspectRatioEvent,
} from "../utilities/media-aspect-ratio";

type MicrophoneState =
  | "not-requested"
  | "requesting"
  | "ready"
  | "active"
  | "failed"
  | "unsupported";

export interface RingTalkbackState {
  disconnected?: boolean;
  reason?: import("../localize").TranslationKey;
  ready: boolean;
  requesting: boolean;
  talking: boolean;
}

export interface RingWebRtcStatus {
  message: string;
  kind: "status" | "error";
}

type SignalMessage =
  | { type: "session"; session_id: string }
  | { type: "answer"; answer: string }
  | { type: "candidate"; candidate: RTCIceCandidateInit }
  | { type: "error"; message?: string; code?: string };

interface CameraWebRtcClientConfig {
  configuration?: RTCConfiguration;
  dataChannel?: string;
}

const STATUS_MESSAGE_DURATION_MS = 3_000;

function describeMicrophoneError(hass: HomeAssistant | undefined, error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") return localize(hass, "talkback.permission_denied");
    if (error.name === "NotFoundError") return localize(hass, "talkback.no_microphone");
    if (error.name === "NotReadableError") return localize(hass, "talkback.microphone_busy");
  }
  return error instanceof Error ? error.message : String(error);
}

@customElement("ring-view-ring-webrtc-player")
export class RingViewRingWebRtcPlayer extends LitElement {
  public static styles = css`
    :host {
      --action-icon-size: 23px;
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: #000;
    }

    video {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: var(--ring-view-talkback-fit-mode, cover);
      background: #000;
    }

    .talkback-controls {
      position: absolute;
      z-index: 4;
      inset: auto 16px 10px;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }

    button {
      display: inline-flex;
      min-height: 46px;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 9px 16px;
      border: 1px solid rgba(255, 255, 255, 0.45);
      border-radius: 999px;
      color: #fff;
      background: rgba(18, 18, 18, 0.78);
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.35);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      pointer-events: auto;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-tap-highlight-color: transparent;
    }

    button:hover {
      background: rgba(36, 36, 36, 0.9);
    }

    button:focus-visible {
      outline: 3px solid var(--ring-view-focus-color, rgba(255, 255, 255, 0.92));
      outline-offset: 3px;
    }

    button.talk-button {
      height: 48px;
    }

    .talk-button > span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    button.talk-button.active {
      color: var(--text-primary-color, #fff);
      border-color: var(--primary-color, #03a9f4);
      background: var(--primary-color, #03a9f4);
    }

    svg {
      width: var(--action-icon-size);
      height: var(--action-icon-size);
      flex: 0 0 auto;
      fill: currentColor;
    }

    .session-status {
      position: absolute;
      z-index: 4;
      inset: 50% auto auto 50%;
      max-width: min(560px, calc(100% - 32px));
      padding: 6px 10px;
      box-sizing: border-box;
      overflow: hidden;
      border-radius: 999px;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(0, 0, 0, 0.66);
      font-size: 12px;
      line-height: 16px;
      text-align: center;
      transform: translate(-50%, -50%);
      white-space: normal;
      pointer-events: none;
    }

    .playback-resume {
      position: absolute;
      z-index: 4;
      top: 50%;
      left: 50%;
      max-width: calc(100% - 32px);
      transform: translate(-50%, -50%);
      white-space: normal;
      min-height: 44px;
      border: 0;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.48);
      box-shadow: none;
      touch-action: manipulation;
    }

    .playback-resume:hover {
      background: rgba(0, 0, 0, 0.64);
    }

    .playback-resume:focus-visible {
      outline-color: var(--ring-view-focus-color, rgba(255, 255, 255, 0.92));
    }

    @media (max-width: 600px) {
      .talkback-controls {
        inset-inline: max(12px, env(safe-area-inset-right))
          max(12px, env(safe-area-inset-left));
        bottom: 8px;
      }
    }

    @media (max-height: 500px) and (orientation: landscape) {
      .talkback-controls {
        bottom: max(8px, env(safe-area-inset-bottom));
      }
    }

  `;

  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ attribute: false }) public entityId = "";
  @property({ type: Boolean }) public muted = false;
  @property({ attribute: false }) public fitMode: FitMode = "cover";
  @property({ attribute: false }) public poster?: string;
  @property({ type: Boolean }) public externalControls = false;

  @state() private microphoneState: MicrophoneState = "not-requested";
  @state() private connectionState: RTCPeerConnectionState | "starting" = "starting";
  @state() private statusMessage = "";
  @state() private statusKind: RingWebRtcStatus["kind"] = "status";
  @state() private actualMuted = false;
  @state() private playbackBlocked = false;
  @state() private readyDispatched = false;

  private connectionToken = 0;
  private startAttempted = false;
  private startedEntityId?: string;
  private peerConnection?: RTCPeerConnection;
  private audioSender?: RTCRtpSender;
  private remoteStream?: MediaStream;
  private localStream?: MediaStream;
  private attachingStream?: MediaStream;
  private sessionId?: string;
  private pendingLocalCandidates: RTCIceCandidateInit[] = [];
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private unsubscribePromise?: Promise<() => void | Promise<void>>;
  private signalingConnection?: HomeAssistant["connection"];
  private microphoneGeneration = 0;
  private microphoneRequest?: Promise<boolean>;
  private playbackRequestPending = false;
  private startQueued = false;
  private activePointerId?: number;
  private keyboardPressed = false;
  private externalPressed = false;
  private pressToken = 0;
  private statusMessageTimeout?: number;
  private lastAspectRatio?: number;

  public connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("blur", this.handleWindowBlur);
    window.addEventListener("pagehide", this.handlePageHide);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
  }

  public disconnectedCallback(): void {
    window.removeEventListener("blur", this.handleWindowBlur);
    window.removeEventListener("pagehide", this.handlePageHide);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.clearStatusMessageTimeout();
    this.connectionToken += 1;
    void this.disposeSession();
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("muted")) {
      this.actualMuted = this.muted;
    }
  }

  protected updated(changed: PropertyValues<this>): void {
    if (changed.has("muted")) {
      const video = this.renderRoot.querySelector<HTMLVideoElement>("video");
      if (video) video.muted = this.actualMuted;
    }

    if (this.signalingConnection && this.hass?.connection !== this.signalingConnection) {
      this.requestLiveResume();
      return;
    }

    const changedKeys = changed as unknown as Map<PropertyKey, unknown>;
    if (
      changedKeys.has("microphoneState")
      || changedKeys.has("connectionState")
      || changedKeys.has("readyDispatched")
      || changedKeys.has("playbackBlocked")
      || changed.has("externalControls")
    ) {
      this.dispatchTalkbackState();
    }

    const entityChanged = changed.has("entityId") && this.startedEntityId !== this.entityId;
    const becameReady = changed.has("hass") && !this.startAttempted && Boolean(this.hass);
    if (entityChanged && this.startAttempted) {
      this.queueSessionStart(true);
    } else if ((entityChanged || becameReady) && this.hass && this.entityId) {
      this.queueSessionStart(false);
    }
  }

  private queueSessionStart(restart: boolean): void {
    if (this.startQueued) return;
    this.startQueued = true;
    queueMicrotask(() => {
      this.startQueued = false;
      if (!this.isConnected) return;
      if (restart) void this.restartSession();
      else void this.startSession();
    });
  }

  protected render() {
    const talking = this.microphoneState === "active";
    const requesting = this.microphoneState === "requesting";
    const connected = this.connectionState === "connected";
    const style = `--ring-view-talkback-fit-mode: ${this.fitMode}`;
    const buttonLabel = actionLabels(this.hass, requesting
      ? "talkback.requesting_microphone"
      : talking ? "talkback.release_to_stop" : "talkback.hold_to_talk",
    );

    return html`
      <video
        style=${style}
        autoplay
        playsinline
        controls
        poster=${ifDefined(this.poster)}
        .muted=${this.actualMuted}
        @loadedmetadata=${this.handleVideoDimensions}
        @resize=${this.handleVideoDimensions}
        @playing=${this.handlePlaying}
      ></video>
      ${this.playbackBlocked ? html`
        <button class="playback-resume" type="button" tabindex="0" @click=${this.resumePlayback}>
          ${this.icon(mdiPlay)}
          <span>${localize(this.hass, "viewer.resume_live")}</span>
        </button>
      ` : nothing}
      ${!this.externalControls && connected && this.readyDispatched && !this.playbackBlocked ? html`<div class="talkback-controls">
        <button
          class=${classMap({ "talk-button": true, active: talking })}
          type="button"
          aria-label=${buttonLabel.full}
          title=${buttonLabel.full}
          aria-pressed=${String(talking)}
          @contextmenu=${(event: Event) => event.preventDefault()}
          @pointerdown=${this.handleTalkPointerDown}
          @pointerup=${this.handleTalkPointerEnd}
          @pointercancel=${this.handleTalkPointerEnd}
          @lostpointercapture=${this.handleTalkPointerEnd}
          @keydown=${this.handleTalkKeyDown}
          @keyup=${this.handleTalkKeyUp}
        >
          ${this.icon(talking ? mdiMicrophone : mdiMicrophoneOff)}
          <span>${buttonLabel.visible}</span>
        </button>
      </div>` : nothing}
      ${!this.externalControls && this.statusMessage && !this.playbackBlocked
        ? html`<div
            class="session-status"
            role=${this.statusKind === "error" ? "alert" : "status"}
            aria-live=${this.statusKind === "error" ? "assertive" : "polite"}
          >
            ${this.statusMessage}
          </div>`
        : nothing}
    `;
  }

  public get videoElement(): HTMLVideoElement | null {
    return this.renderRoot.querySelector("video");
  }

  // PiP can outlive the visible controls. Release even a muted track, and
  // invalidate a permission prompt that might finish after the transition.
  public releaseMicrophone(): void {
    this.cancelActivePress();
    this.microphoneGeneration++;
    this.microphoneRequest = undefined;
    this.stopLocalTracks();
    this.microphoneState = "not-requested";
  }

  private stopLocalTracks(): void {
    this.attachingStream?.getTracks().forEach(track => track.stop());
    this.attachingStream = undefined;
    this.localStream?.getTracks().forEach(track => track.stop());
    this.localStream = undefined;
  }

  public stopTalking = (): void => {
    const wasExternalPressed = this.externalPressed;
    this.externalPressed = false;
    if (wasExternalPressed) this.pressToken += 1;
    const track = this.localStream?.getAudioTracks()[0];
    if (track) track.enabled = false;
    if (this.microphoneState === "active") {
      this.microphoneState = "ready";
      this.showStatusMessage("");
    }
  };

  public startTalking = (): void => {
    if (
      this.externalPressed
      || this.connectionState !== "connected"
      || !this.readyDispatched
      || this.playbackBlocked
    ) {
      return;
    }
    this.externalPressed = true;
    const token = ++this.pressToken;
    void this.startTalkingForPress(token);
  };

  private async restartSession(): Promise<void> {
    const token = ++this.connectionToken;
    await this.disposeSession();
    if (token !== this.connectionToken || !this.isConnected) return;
    this.startAttempted = false;
    await this.startSession();
  }

  private async startSession(): Promise<void> {
    if (this.startAttempted || !this.hass || !this.entityId) return;
    if (!this.hass.connection || typeof RTCPeerConnection === "undefined") {
      this.dispatchFailure(localize(this.hass, "talkback.webrtc_unavailable"));
      return;
    }

    this.startAttempted = true;
    this.startedEntityId = this.entityId;
    const token = ++this.connectionToken;
    const connection = this.hass.connection;
    if (connection.connected === false) {
      this.requestLiveResume();
      return;
    }
    this.signalingConnection = connection;
    connection.addEventListener?.("disconnected", this.requestLiveResume);
    this.connectionState = "starting";
    this.microphoneState = "not-requested";
    this.showStatusMessage(localize(this.hass, "talkback.connecting"));
    this.readyDispatched = false;
    this.playbackBlocked = false;
    this.pendingLocalCandidates = [];
    this.pendingRemoteCandidates = [];
    this.sessionId = undefined;

    try {
      const clientConfig = await this.hass.callWS<CameraWebRtcClientConfig>({
        type: "camera/webrtc/get_client_config",
        entity_id: this.entityId,
      });
      if (token !== this.connectionToken) return;

      const peerConnection = new RTCPeerConnection(clientConfig.configuration ?? {});
      this.peerConnection = peerConnection;
      this.remoteStream = new MediaStream();
      if (clientConfig.dataChannel) peerConnection.createDataChannel(clientConfig.dataChannel);

      peerConnection.ontrack = (event) => this.handleRemoteTrack(event, token);
      peerConnection.onicecandidate = (event) => {
        if (event.candidate?.candidate) void this.handleLocalCandidate(event.candidate, token);
      };
      peerConnection.onconnectionstatechange = () => this.handleConnectionState(token);

      const audioTransceiver = peerConnection.addTransceiver("audio", {
        direction: "sendrecv",
      });
      this.audioSender = audioTransceiver.sender;
      peerConnection.addTransceiver("video", { direction: "recvonly" });

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      if (token !== this.connectionToken || !peerConnection.localDescription?.sdp) return;

      this.unsubscribePromise = Promise.resolve(
        connection.subscribeMessage<SignalMessage>(
          (message) => void this.handleSignalMessage(message, token),
          {
            type: "camera/webrtc/offer",
            entity_id: this.entityId,
            offer: peerConnection.localDescription.sdp,
          },
          {
            // A camera offer belongs to this peer only. HA's ordinary event
            // subscriptions auto-resubscribe, but replaying this offer would
            // give a previously negotiated peer a different Ring session.
            resubscribe: false,
            preCheck: () => token === this.connectionToken && this.isConnected,
          },
        ),
      );
      await this.unsubscribePromise;
    } catch (error) {
      if (token === this.connectionToken) {
        this.fail(error instanceof Error ? error.message : String(error));
      }
    }
  }

  private ensureMicrophone = async (): Promise<boolean> => {
    if (
      this.connectionState !== "connected"
      || !this.audioSender
    ) {
      return false;
    }
    if (["ready", "active"].includes(this.microphoneState)) {
      return true;
    }
    if (this.microphoneRequest) {
      return this.microphoneRequest;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.microphoneState = "unsupported";
      this.showStatusMessage(localize(this.hass, "talkback.https_required"), "error");
      return false;
    }

    const token = this.connectionToken;
    const generation = this.microphoneGeneration;
    const stale = () => token !== this.connectionToken || generation !== this.microphoneGeneration;
    this.microphoneState = "requesting";
    this.showStatusMessage("");
    const request = (async (): Promise<boolean> => {
      let localStream: MediaStream | undefined;
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        if (stale() || !this.audioSender) {
          localStream.getTracks().forEach((track) => track.stop());
          return false;
        }

        const track = localStream.getAudioTracks()[0];
        if (!track) throw new Error(localize(this.hass, "talkback.no_microphone"));
        track.enabled = false;
        track.addEventListener("ended", () => {
          if (stale() || this.localStream !== localStream) return;
          this.cancelActivePress();
          this.localStream = undefined;
          this.microphoneState = "failed";
          this.showStatusMessage(localize(this.hass, "talkback.microphone_ended"), "error");
        });
        // PiP and teardown must be able to stop capture even if replaceTrack never settles.
        this.attachingStream = localStream;
        await this.audioSender.replaceTrack(track);
        if (stale()) return false;
        if (track.readyState === "ended") throw new Error(localize(this.hass, "talkback.microphone_ended"));

        this.localStream?.getTracks().forEach((item) => item.stop());
        this.localStream = localStream;
        this.microphoneState = "ready";
        this.showStatusMessage("");
        return true;
      } catch (error) {
        if (stale()) return false;
        localStream?.getTracks().forEach((track) => track.stop());
        this.microphoneState = "failed";
        this.showStatusMessage(describeMicrophoneError(this.hass, error), "error");
        return false;
      } finally {
        if (this.attachingStream === localStream) this.attachingStream = undefined;
      }
    })();

    this.microphoneRequest = request;
    try {
      return await request;
    } finally {
      if (this.microphoneRequest === request) this.microphoneRequest = undefined;
    }
  };

  private handleTalkPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !event.isPrimary || this.isTalkPressed()) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    this.activePointerId = event.pointerId;
    const token = ++this.pressToken;
    void this.startTalkingForPress(token);
  };

  private handleTalkPointerEnd = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) return;
    this.activePointerId = undefined;
    this.pressToken += 1;
    this.stopTalking();
  };

  private handleTalkKeyDown = (event: KeyboardEvent): void => {
    if (
      (event.key === " " || event.key === "Enter")
      && !event.repeat
      && !this.isTalkPressed()
    ) {
      event.preventDefault();
      this.keyboardPressed = true;
      const token = ++this.pressToken;
      void this.startTalkingForPress(token);
    }
  };

  private handleTalkKeyUp = (event: KeyboardEvent): void => {
    if ((event.key === " " || event.key === "Enter") && this.keyboardPressed) {
      event.preventDefault();
      this.keyboardPressed = false;
      this.pressToken += 1;
      this.stopTalking();
    }
  };

  private async startTalkingForPress(pressToken: number): Promise<void> {
    if (this.connectionState !== "connected") return;
    const microphoneReady = await this.ensureMicrophone();
    if (
      !microphoneReady
      || pressToken !== this.pressToken
      || !this.isTalkPressed()
      || document.hidden
    ) {
      return;
    }
    const track = this.localStream?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = true;
    this.microphoneState = "active";
    this.showStatusMessage("");
  }

  private isTalkPressed(): boolean {
    return this.activePointerId !== undefined || this.keyboardPressed || this.externalPressed;
  }

  private cancelActivePress(): void {
    this.activePointerId = undefined;
    this.keyboardPressed = false;
    this.externalPressed = false;
    this.pressToken += 1;
    this.stopTalking();
  }

  private handleWindowBlur = (): void => this.cancelActivePress();

  private handlePageHide = (): void => {
    this.clearStatusMessageTimeout();
    this.requestLiveResume();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.cancelActivePress();
  };

  private async handleSignalMessage(message: SignalMessage, token: number): Promise<void> {
    if (token !== this.connectionToken || !this.peerConnection) return;
    try {
      if (message.type === "session") {
        if (this.sessionId && this.sessionId !== message.session_id) {
          this.requestLiveResume();
          return;
        }
        this.sessionId = message.session_id;
        await this.flushLocalCandidates(token);
      } else if (message.type === "answer") {
        if (!this.peerConnection.remoteDescription && this.peerConnection.signalingState !== "closed") {
          await this.peerConnection.setRemoteDescription({ type: "answer", sdp: message.answer });
          await this.flushRemoteCandidates(token);
        }
      } else if (message.type === "candidate") {
        const candidate = message.candidate.sdpMid != null
          || message.candidate.sdpMLineIndex != null
          ? message.candidate
          : { ...message.candidate, sdpMid: "0" };
        if (this.peerConnection.remoteDescription) {
          await this.peerConnection.addIceCandidate(candidate);
        } else {
          this.pendingRemoteCandidates.push(candidate);
        }
      } else if (message.type === "error") {
        this.fail(message.message || message.code || localize(this.hass, "viewer.live_failed"));
      }
    } catch (error) {
      if (token === this.connectionToken) {
        this.fail(error instanceof Error ? error.message : String(error));
      }
    }
  }

  private async handleLocalCandidate(candidate: RTCIceCandidate, token: number): Promise<void> {
    if (token !== this.connectionToken) return;
    const data = candidate.toJSON();
    if (!this.sessionId) {
      this.pendingLocalCandidates.push(data);
      return;
    }
    try {
      await this.sendCandidate(data, token);
    } catch (error) {
      if (token === this.connectionToken) {
        this.fail(error instanceof Error ? error.message : String(error));
      }
    }
  }

  private async sendCandidate(candidate: RTCIceCandidateInit, token: number): Promise<void> {
    if (token !== this.connectionToken || !this.sessionId || !this.hass) return;
    await this.hass.callWS({
      type: "camera/webrtc/candidate",
      entity_id: this.entityId,
      session_id: this.sessionId,
      candidate,
    });
  }

  private async flushLocalCandidates(token: number): Promise<void> {
    const candidates = this.pendingLocalCandidates.splice(0);
    for (const candidate of candidates) await this.sendCandidate(candidate, token);
  }

  private async flushRemoteCandidates(token: number): Promise<void> {
    const candidates = this.pendingRemoteCandidates.splice(0);
    for (const candidate of candidates) {
      if (token !== this.connectionToken || !this.peerConnection) return;
      await this.peerConnection.addIceCandidate(candidate);
    }
  }

  private handleRemoteTrack(event: RTCTrackEvent, token: number): void {
    if (token !== this.connectionToken || !this.remoteStream) return;
    if (!this.remoteStream.getTracks().includes(event.track)) {
      this.remoteStream.addTrack(event.track);
    }
    if (event.track.kind === "audio") {
      this.dispatchEvent(
        new CustomEvent("ring-webrtc-capabilities", {
          detail: { hasAudio: true, hasVideo: true },
          bubbles: true,
          composed: true,
        }),
      );
    }

    const video = this.renderRoot.querySelector<HTMLVideoElement>("video");
    if (!video) return;
    if (video.srcObject !== this.remoteStream) video.srcObject = this.remoteStream;
    // Ring may deliver audio before video. Starting an audio-only MediaStream
    // is rejected by the Companion app after its orientation reload because
    // that new Web View has no playback gesture. Let the video track make the
    // stream playable first, like Home Assistant's native camera component.
    if (event.track.kind !== "video") return;
    void video.play().catch(() => this.retryPlaybackMuted(video, token));
  }

  private retryPlaybackMuted(video: HTMLVideoElement, token: number): void {
    if (token !== this.connectionToken) return;
    this.actualMuted = true;
    video.muted = true;
    this.showStatusMessage(localize(this.hass, "talkback.playback_muted"));
    queueMicrotask(() => {
      if (token !== this.connectionToken || !video.isConnected) return;
      void video.play().catch((error: unknown) => {
        if (token === this.connectionToken) {
          this.handlePlaybackRejection(error);
        }
      });
    });
  }

  private handlePlaybackRejection(error: unknown): void {
    if (error instanceof DOMException && ["NotAllowedError", "AbortError"].includes(error.name)) {
      this.cancelActivePress();
      this.playbackBlocked = true;
      this.showStatusMessage("");
      this.dispatchEvent(new CustomEvent("ring-webrtc-playback-blocked", {
        bubbles: true, composed: true,
      }));
      return;
    }
    this.fail(localize(this.hass, "viewer.live_failed"));
  }

  private resumePlayback = (): void => {
    const video = this.renderRoot.querySelector<HTMLVideoElement>("video");
    if (!video || this.playbackRequestPending) return;
    const token = this.connectionToken;
    this.playbackRequestPending = true;
    // Call play directly in the tap handler, while iOS user activation exists.
    void video.play().catch((error: unknown) => {
      if (token === this.connectionToken) this.handlePlaybackRejection(error);
    }).finally(() => {
      if (token === this.connectionToken) this.playbackRequestPending = false;
    });
  };

  private handlePlaying = (): void => {
    if (!this.peerConnection || !this.isConnected) return;
    const video = this.renderRoot.querySelector<HTMLVideoElement>("video");
    if (video) this.reportVideoAspectRatio(video);
    const wasBlocked = this.playbackBlocked;
    if (this.shadowRoot?.activeElement?.classList.contains("playback-resume")) {
      this.renderRoot.querySelector<HTMLVideoElement>("video")?.focus();
    }
    this.playbackBlocked = false;
    if (this.readyDispatched && !wasBlocked) return;
    this.readyDispatched = true;
    this.dispatchEvent(
      new CustomEvent("ring-webrtc-ready", { bubbles: true, composed: true }),
    );
  };

  private handleVideoDimensions = (event: Event): void => {
    if (
      event.currentTarget instanceof HTMLVideoElement
      && event.currentTarget === this.renderRoot.querySelector("video")
    ) {
      this.reportVideoAspectRatio(event.currentTarget);
    }
  };

  private reportVideoAspectRatio(video: HTMLVideoElement): void {
    const aspectRatio = aspectRatioFromMedia(video);
    if (
      aspectRatio === undefined
      || aspectRatiosMatch(this.lastAspectRatio, aspectRatio)
    ) {
      return;
    }
    this.lastAspectRatio = aspectRatio;
    this.dispatchEvent(mediaAspectRatioEvent(aspectRatio));
  }

  private handleConnectionState(token: number): void {
    if (token !== this.connectionToken || !this.peerConnection) return;
    this.connectionState = this.peerConnection.connectionState;
    if (this.connectionState === "connected") {
      this.showStatusMessage("");
    } else if (this.connectionState === "disconnected") {
      this.cancelActivePress();
      this.dispatchTalkbackState();
      if (!this.externalControls) {
        this.showStatusMessage(localize(this.hass, "talkback.temporarily_disconnected"));
      }
    } else if (this.connectionState === "failed") {
      this.fail(localize(this.hass, "viewer.live_failed"));
    }
  }

  private fail(message: string): void {
    const token = ++this.connectionToken;
    // Local media is released synchronously. Backend acknowledgment must not
    // delay the error/Retry UI, especially after an already-playing peer fails.
    void this.disposeSession();
    if (token !== this.connectionToken || !this.isConnected) return;
    this.connectionState = "failed";
    this.showStatusMessage(message, "error");
    this.dispatchFailure(message);
  }

  private requestLiveResume = (): void => {
    this.connectionToken += 1;
    // Release microphone/peer synchronously, even if WebSocket unsubscribe is
    // still pending. Old asynchronous callbacks are invalidated by the token.
    void this.disposeSession();
    this.dispatchEvent(new CustomEvent("ring-webrtc-resume", {
      bubbles: true, composed: true,
    }));
  };

  private showStatusMessage(
    message: string,
    kind: RingWebRtcStatus["kind"] = "status",
  ): void {
    this.clearStatusMessageTimeout();
    this.statusMessage = message;
    this.statusKind = kind;
    this.dispatchEvent(
      new CustomEvent<RingWebRtcStatus>("ring-webrtc-status", {
        detail: { message, kind },
        bubbles: true,
        composed: true,
      }),
    );
    if (!message) return;
    this.statusMessageTimeout = window.setTimeout(() => {
      this.statusMessageTimeout = undefined;
      this.showStatusMessage("");
    }, STATUS_MESSAGE_DURATION_MS);
  }

  private dispatchTalkbackState(): void {
    const detail: RingTalkbackState = {
      disconnected: this.connectionState === "disconnected"
        || (this.readyDispatched && this.connectionState !== "connected"),
      reason: window.isSecureContext === false ? "talkback.https_required" : undefined,
      ready:
        window.isSecureContext !== false && this.connectionState === "connected"
        && this.readyDispatched
        && !this.playbackBlocked,
      requesting: this.microphoneState === "requesting",
      talking: this.microphoneState === "active",
    };
    this.dispatchEvent(
      new CustomEvent<RingTalkbackState>("ring-talkback-state", {
        detail,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private clearStatusMessageTimeout(): void {
    if (this.statusMessageTimeout === undefined) return;
    window.clearTimeout(this.statusMessageTimeout);
    this.statusMessageTimeout = undefined;
  }

  private dispatchFailure(message: string): void {
    this.dispatchEvent(
      new CustomEvent("ring-webrtc-error", {
        detail: { message },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async disposeSession(): Promise<void> {
    this.cancelActivePress();
    const connection = this.signalingConnection;
    this.signalingConnection = undefined;
    // HA iterates a live array of listeners. Splicing it during disconnected
    // dispatch skips the next consumer. Only unregistering is deferred; the
    // microphone, peer and stale-callback tokens are released immediately.
    if (connection) queueMicrotask(() => {
      connection.removeEventListener?.("disconnected", this.requestLiveResume);
    });
    this.microphoneRequest = undefined;
    this.playbackRequestPending = false;
    this.readyDispatched = false;
    this.playbackBlocked = false;
    const unsubscribePromise = this.unsubscribePromise;
    this.unsubscribePromise = undefined;

    if (this.peerConnection) {
      this.peerConnection.ontrack = null;
      this.peerConnection.onicecandidate = null;
      this.peerConnection.onconnectionstatechange = null;
      this.peerConnection.close();
      this.peerConnection = undefined;
    }
    this.stopLocalTracks();
    this.remoteStream?.getTracks().forEach((track) => track.stop());
    this.remoteStream = undefined;
    this.audioSender = undefined;
    this.sessionId = undefined;
    this.pendingLocalCandidates = [];
    this.pendingRemoteCandidates = [];

    const video = this.renderRoot.querySelector<HTMLVideoElement>("video");
    if (video) {
      video.pause();
      video.srcObject = null;
      video.removeAttribute("src");
      video.load();
    }

    if (unsubscribePromise) {
      try {
        const unsubscribe = await unsubscribePromise;
        await unsubscribe();
      } catch {
        // The WebSocket subscription either failed or was already closed.
      }
    }
  }

  private icon(path: string) {
    return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ring-view-ring-webrtc-player": RingViewRingWebRtcPlayer;
  }
}
