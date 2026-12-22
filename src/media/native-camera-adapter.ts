import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import type { HassEntity, HomeAssistant } from "../types";
import {
  aspectRatioFromMedia,
  aspectRatiosMatch,
  mediaAspectRatioEvent,
} from "../utilities/media-aspect-ratio";

import { applicationRoot, InlineLive } from "./inline-live";
import type { PictureSource } from "./picture-in-picture";
import type { TranslationKey } from "../localize";
import { CompanionMicrophone, type CompanionBridge } from "./companion-microphone";
import type { RingTalkbackState } from "./ring-webrtc-player";

type MicrophoneState = "off" | "connecting" | "on" | "denied";
interface NativeStream extends HTMLElement {
  readonly videoElement?: HTMLVideoElement;
  readonly pictureSize?: { width: number; height: number };
  requestPictureInPicture?(): Promise<void>;
}
interface NativeMicrophone extends HTMLElement {
  readonly microphoneState: MicrophoneState;
  toggleMicrophone(): Promise<void>;
}
export type NativeTalkbackState = RingTalkbackState;

export type NativeConnection = "connected" | "reconnecting" | "disconnected" | "unavailable";
export type NativeAdapterFailure = "component-unavailable";
export interface NativeMediaCapabilities {
  hasAudio?: boolean;
  hasVideo?: boolean;
}

const isChromium = () => /\b(?:HeadlessChrome|Chrome|Chromium)\//.test(navigator.userAgent);
// The native loading arc is painted separately from HA's spinner. Mask
// only its spot on the controls layer, leaving the transport bar usable.
const reconnectMask = css`
  mask-image:
    radial-gradient(circle at 50% calc(50% - 12px), transparent 37px, black 38px),
    linear-gradient(transparent calc(100% - 64px), black calc(100% - 64px));
`;

const restartEvents = ["emptied", "pause", "play", "loadeddata", "playing", "resize", "error"] as const;
const NATIVE_TAG = "ha-camera-stream";
const LOAD_TIMEOUT_MS = 8_000;
const NATIVE_LAYOUT_STYLE_ID = "ring-view-native-layout";
const RECONNECT_STYLE_ID = "ring-view-webrtc-reconnect";

async function waitForDefinition(tag: string, timeout: number): Promise<boolean> {
  if (customElements.get(tag)) return true;
  let timeoutId: number | undefined;
  try {
    await Promise.race([
      customElements.whenDefined(tag),
      new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => reject(new Error("timeout")), timeout);
      }),
    ]);
    return Boolean(customElements.get(tag));
  } catch {
    return false;
  } finally {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  }
}

export async function ensureNativeCameraAvailable(): Promise<boolean> {
  if (customElements.get(NATIVE_TAG)) return true;
  try {
    const helpers = await window.loadCardHelpers?.();
    await helpers?.importMoreInfoControl?.("camera");
  } catch {
    // The compatibility fallback below handles unavailable internal APIs.
  }
  return waitForDefinition(NATIVE_TAG, LOAD_TIMEOUT_MS);
}

@customElement("ring-view-native-camera-adapter")
export class RingViewNativeCameraAdapter extends LitElement {
  public static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: transparent;
    }

    video[data-rv-restarting][controls]:not(:fullscreen)::-webkit-media-controls {
      ${reconnectMask}
    }

    ha-camera-player,
    ha-camera-stream {
      display: block;
      width: 100%;
      height: 100%;
    }
  `;

  @property({ attribute: false }) public expandedLive = false;
  private useViewer = false;
  @property({ attribute: false }) public persistentLive = false;
  private live?: InlineLive;
  private liveListeners?: AbortController;
  @state() private useLocalPlayer = false;

  @property({ attribute: false }) public stateObj?: HassEntity;
  @property({ type: Boolean }) public controls = true;
  @property({ type: Boolean }) public muted = true;
  @property({ type: Boolean, attribute: "allow-exoplayer" })
  public allowExoPlayer = true;
  @property({ type: Number, attribute: false }) public aspectRatio?: number;
  @property({ attribute: false }) public fitMode: "cover" | "contain" | "fill" =
    "cover";
  @property({ type: Boolean, attribute: "passive-surface" })
  public passiveSurface = false;

  @property({ type: Boolean }) public nativeTalkback = false;
  @property({ attribute: false }) public connection?: HomeAssistant["connection"];
  private watchedConnection?: HomeAssistant["connection"];
  @state() private streamGeneration = 0;
  private streamType?: string;
  @property({ attribute: false }) public appBridge?: CompanionBridge;
  private appMic?: CompanionMicrophone;
  private appDisconnected = false;
  private microphone?: NativeMicrophone;
  private holding = false;
  private nativeCapability = true;
  private micError?: TranslationKey;
  private releaseGeneration = 0;

  @state() private nativeAvailable = Boolean(customElements.get(NATIVE_TAG));
  private eventHost?: HTMLElement;
  private eventRoot?: ShadowRoot;
  private mediaObserver?: MutationObserver;
  private controlsObserver?: MutationObserver;
  private releaseControls?: () => void;
  private controlsPlayer?: HTMLElement;
  private controlsHidden = false;
  private observedMedia = new Set<HTMLImageElement | HTMLVideoElement>();
  private lastAspectRatio?: { ratio: number; kind: "image" | "video" };
  private handledStreamEvents = new WeakSet<Event>();
  private ready = false;

  private restartingVideo?: HTMLVideoElement;
  private lastVideo?: HTMLVideoElement;
  private lastVideoSource?: HTMLVideoElement["srcObject"];

  public get pictureSource(): PictureSource | undefined {
    if (this.live) {
      const source = this.live.player.pictureSource;
      if (!source) return;
      const video = source.video;
      return { video, park: () => {
        if (!this.live?.park(video)) return false;
        const display = this.renderRoot.querySelector("video");
        if (display) {
          video.muted = display.muted;
          video.volume = display.volume;
          display.srcObject = null;
        }
        this.releaseLive(true);
        return true;
      } };
    }
    const host = this.eventHost as NativeStream | undefined;
    if (!host) return undefined;
    // A current HA frontend knows which of its candidate players is shown.
    // On older frontends accept only one unambiguous in-page video.
    let video: HTMLVideoElement | undefined;
    if ("videoElement" in host) {
      video = host.videoElement;
    } else {
      const videos = [...this.observedMedia].filter((item): item is HTMLVideoElement =>
        item instanceof HTMLVideoElement && item.isConnected && !item.hidden
        && !(item.getRootNode() as ShadowRoot).host?.matches(".hidden, [hidden]"));
      if (videos.length === 1) video = videos[0];
    }
    if (!video?.isConnected) return undefined;
    const mjpeg = (video.getRootNode() as ShadowRoot).host?.localName === "ha-mjpeg-player";
    const request = typeof host.requestPictureInPicture === "function"
      ? () => host.requestPictureInPicture!() : undefined;
    if (mjpeg && !request) return undefined;
    return { video, request, mjpeg };
  }

  private setVideoRestarting(video?: HTMLVideoElement): void {
    if (this.restartingVideo === video) return;
    this.clearRestartVideo();
    this.restartingVideo = video;
    if (video && isChromium()) video.setAttribute("data-rv-restarting", "");
    if (video && this.live) {
      // The visible dashboard copy is a different video. Reuse HA's
      // in-memory still only during this source handover.
      const poster = this.live.player.pictureSource?.video.poster;
      if (poster?.startsWith("data:image/")) video.poster = poster;
    }
    this.dispatchEvent(new CustomEvent("native-video-restarting", { detail: Boolean(video) }));
  }

  private clearRestartVideo(): void {
    const video = this.restartingVideo;
    if (!video) return;
    video.removeAttribute("data-rv-restarting");
    if (video.parentNode === this.renderRoot) video.removeAttribute("poster");
    this.restartingVideo = undefined;
  }

  private playGuardTimer?: number;

  private clearPlayGuard = (): void => {
    window.clearTimeout(this.playGuardTimer);
    this.playGuardTimer = undefined;
    this.controlsPlayer?.removeAttribute("data-rv-talk-handover");
  };

  // HA sets paused on emptied, including while replacing a WebRTC stream
  // to add the first microphone sender. Let HA resume its own video. If
  // autoplay fails, the real Play control must still become accessible.
  private guardTalkHandover(video: HTMLVideoElement): void {
    if (!this.controlsPlayer || !this.holding || !this.micInUse()
      || this.streamType !== "web_rtc" || this.playGuardTimer !== undefined) return;
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return;
    this.controlsPlayer.setAttribute("data-rv-talk-handover", "");
    this.playGuardTimer = window.setTimeout(this.clearPlayGuard, 6000);
  }

  private observeRestart = (event: Event): void => {
    const video = event.currentTarget;
    if (!this.ready || !(video instanceof HTMLVideoElement)
      || video !== this.pictureSource?.video) return;
    if (event.type === "emptied" || event.type === "pause") this.guardTalkHandover(video);
    if (event.type === "pause") return;
    if (event.type === "playing" || event.type === "play" || event.type === "error") {
      this.clearPlayGuard();
      if (event.type !== "playing") return;
    }
    if (event.type === "loadeddata" && this.playGuardTimer !== undefined) {
      window.clearTimeout(this.playGuardTimer);
      this.playGuardTimer = window.setTimeout(this.clearPlayGuard, 350);
    }
    if (event.type === "emptied") {
      // HA can keep its loaded flag across WebRTC restarts. Ignore late
      // emptied events and background candidates, including HLS upgrades.
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
        && (this.streamType === "web_rtc" || (video === this.lastVideo && this.lastVideoSource))) {
        this.setVideoRestarting(video);
      }
    } else if (video === this.restartingVideo && !video.error && video.videoWidth > 0
      && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      this.setVideoRestarting();
    }
  };

  private notifyVideoChange = (): void => {
    const video = this.pictureSource?.video;
    if (!this.live && this.restartingVideo && video !== this.restartingVideo) this.setVideoRestarting();
    // A native WebRTC restart can keep the same video and dimensions.
    // The persistent dashboard display still needs the replacement stream.
    const source = video?.srcObject;
    if (video === this.lastVideo && source === this.lastVideoSource) return;
    this.lastVideoSource = source;
    this.lastVideo = video;
    this.dispatchEvent(new CustomEvent("native-video-changed"));
  };

  public connectedCallback(): void {
    super.connectedCallback();
    void this.loadNativeComponent();
  }

  public disconnectedCallback(): void {
    this.stopTalking();
    this.unwatchConnection();
    this.releaseLive();
    this.detachEventListeners();
    this.unwatchControls();
    this.replaceChildren();
    super.disconnectedCallback();
  }

  protected render() {
    if (!this.nativeAvailable || !this.stateObj) return nothing;
    if (this.persistentLive && !this.useLocalPlayer && applicationRoot()) {
      return html`<video autoplay playsinline disablepictureinpicture
        style="display:block;width:100%;height:100%;object-fit:${this.fitMode}"
        .muted=${this.muted} ?controls=${this.controls}
        @click=${this.handleSurfaceClick}
        @loadeddata=${this.displayReady} @playing=${this.displayReady} @resize=${this.displayReady}></video>`;
    }
    if (this.useViewer) {
      // HA owns the viewport, gestures, status and media controls. Its single
      // stream still feeds our hold-to-talk and PiP lifecycle.
      return keyed(this.streamGeneration, html`
        <ha-camera-player fill
          .stateObj=${this.stateObj}
          .allowExoPlayer=${this.allowExoPlayer}
          @camera-stream-status-changed=${this.handleViewerStatus}
          @camera-capabilities-changed=${this.handleCameraCapabilities}
          @stream-type-changed=${this.handleStreamType}
          @microphone-changed=${this.handleMicrophone}
        ></ha-camera-player>
      `);
    }
    return keyed(this.streamGeneration, html`
      <ha-camera-stream
        .stateObj=${this.stateObj}
        .controls=${this.controls}
        .muted=${this.muted}
        .allowExoPlayer=${this.allowExoPlayer}
        .aspectRatio=${this.aspectRatio}
        .fitMode=${this.fitMode}
        .mjpegVideo=${Boolean(document.pictureInPictureEnabled
          && typeof customElements.get(NATIVE_TAG)?.prototype.requestPictureInPicture === "function")}
        @camera-stream-status-changed=${this.handleViewerStatus}
        @camera-capabilities-changed=${this.handleCameraCapabilities}
        @stream-type-changed=${this.handleStreamType}
        @microphone-changed=${this.handleMicrophone}
      ></ha-camera-stream>
    `);
  }

  private releaseLive(parked = false): void {
    this.liveListeners?.abort();
    this.liveListeners = undefined;
    if (!parked) this.live?.close();
    this.live = undefined;
    const display = this.renderRoot.querySelector("video");
    if (display) display.srcObject = null;
  }

  private displayReady = (event: Event): void => {
    const display = event.currentTarget as HTMLVideoElement;
    if (!this.live || !display.videoWidth || display.error
      || display.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
      || !display.srcObject || display.srcObject !== this.live.player.pictureSource?.video.srcObject) return;
    this.setVideoRestarting();
    this.reportMediaAspectRatio(display);
    this.handleReady();
    this.live.player.reportTalkback();
  };

  private syncDisplay = (): void => {
    const player = this.live?.player;
    const display = this.renderRoot.querySelector("video");
    if (!player || !display) return;
    if (player.streamType && player.streamType !== "web_rtc") {
      this.setVideoRestarting();
      this.releaseLive();
      this.useLocalPlayer = true;
      return;
    }
    const source = player.pictureSource?.video;
    if (source?.srcObject && display.srcObject !== source.srcObject) {
      // Only the visible controls should play audio. The HA video handles
      // sound itself once its dashboard has been removed.
      if (this.ready) this.setVideoRestarting(display);
      source.muted = true;
      display.srcObject = source.srcObject;
    }
    this.notifyVideoChange();
  };

  private attachLive(root: ShadowRoot): void {
    if (!this.stateObj) return;
    if (!this.live) {
      this.live = InlineLive.acquire(this.stateObj.entity_id, this.connection);
      const player = this.live.player;
      this.liveListeners = new AbortController();
      const options = { signal: this.liveListeners.signal };
      for (const name of ["native-video-changed", "native-media-ready", "ring-view-media-aspect-ratio"]) {
        player.addEventListener(name, this.syncDisplay, options);
      }
      // The hidden source can decode before the visible copy. Only a
      // playable frame on the current display ends a dashboard restart.
      player.addEventListener("native-video-restarting", event => {
        const display = this.renderRoot.querySelector("video");
        if (display && (event as CustomEvent<boolean>).detail) this.setVideoRestarting(display);
      }, options);
      for (const name of ["native-stream-type", "native-live-resume", "native-media-error", "native-media-capabilities", "ring-talkback-state", "native-connection"]) {
        player.addEventListener(name, event => {
          this.dispatchEvent(new CustomEvent(name, { detail: (event as CustomEvent).detail }));
        }, options);
      }
    }
    const player = this.live.player;
    player.nativeTalkback = this.nativeTalkback;
    player.appBridge = this.appBridge;
    player.stateObj = this.stateObj;
    player.connection = this.connection;
    if (!player.isConnected) root.append(player);
    this.syncDisplay();
  }

  private handleViewerStatus = (event: CustomEvent<{
    type?: string; connecting?: boolean; disconnected?: string; unavailable?: boolean;
  }>): void => {
    this.notifyVideoChange();
    const status = event.detail;
    if (!status) return;
    const lost = Boolean(status.connecting || status.disconnected || status.unavailable);
    if (this.appBridge && this.nativeTalkback && (lost || status.type) && this.appDisconnected !== lost) {
      this.appDisconnected = lost;
      if (lost) this.stopTalking();
      this.reportTalkback();
    }
    if (this.ready && (lost || status.type)) {
      const detail: NativeConnection = status.unavailable ? "unavailable" : status.disconnected
        ? "disconnected" : status.connecting ? "reconnecting" : "connected";
      this.dispatchEvent(new CustomEvent("native-connection", { detail }));
    }
    if (this.useViewer && status.type && !lost) this.handleReady();
  };

  private handleCameraCapabilities = (event: CustomEvent): void => {
    if (!this.nativeTalkback) return;
    this.nativeCapability = event.detail?.capabilities?.two_way_audio === true;
    if (!this.nativeCapability) this.stopTalking();
    this.reportTalkback();
  };

  private handleStreamType = (event: CustomEvent): void => {
    this.streamType = event.detail?.type;
    this.dispatchEvent(new CustomEvent("native-stream-type", { detail: { type: this.streamType } }));
    this.notifyVideoChange();
    if (!this.nativeTalkback) return;
    if (this.streamType !== "web_rtc") this.stopTalking();
    this.reportTalkback();
  };

  private handleMicrophone = (event: CustomEvent<{ state: MicrophoneState }>): void => {
    if (!this.nativeTalkback || this.appBridge) return;
    // The originating HA WebRTC player owns the track. Use its current state
    // when stopping: a stale toggle against a replacement player could start it.
    const source = event.composedPath()[0] as NativeMicrophone;
    if (typeof source.toggleMicrophone !== "function" || !source.microphoneState) return;
    if (!this.isConnected || !source.isConnected) return;
    this.microphone = source;
    if ((!this.holding || document.hidden) && this.micInUse()) this.stopTalking();
    this.reportTalkback();
  };

  private micInUse(): boolean {
    const state = this.microphone?.microphoneState;
    return state === "on" || state === "connecting";
  }

  private talkbackState(): NativeTalkbackState {
    const state = this.appBridge ? this.appMic?.state : this.microphone?.microphoneState;
    let reason = this.micError;
    if (!window.isSecureContext && !this.appBridge) reason = "talkback.https_required";
    else if (!this.nativeCapability) reason = "talkback.native_unavailable";
    else if (state === "denied") reason = "talkback.permission_denied";
    else if (this.streamType && this.streamType !== "web_rtc") reason = "talkback.webrtc_required";
    return {
      ready: this.ready && this.streamType === "web_rtc" && !reason
        && (!this.appBridge || (!this.appDisconnected && this.connection?.connected !== false)),
      requesting: state === "connecting",
      talking: state === "on" && this.holding,
      reason,
    };
  }

  private reportTalkback(): void {
    this.dispatchEvent(new CustomEvent("ring-talkback-state", { detail: this.talkbackState() }));
  }

  public startTalking(): void {
    if (this.live) return this.live.player.startTalking();
    if (!this.nativeTalkback || !this.isConnected || document.hidden || this.holding
      || this.micInUse() || !this.talkbackState().ready) return;
    if (this.appBridge) {
      if (!this.stateObj || this.appMic) return;
      this.holding = true;
      const mic = new CompanionMicrophone(this.appBridge, result => {
        if (mic !== this.appMic) return;
        if (result !== "on") {
          this.appMic = undefined;
          this.holding = false;
          this.micError = result === "denied" ? "talkback.permission_denied"
            : result === "failed" ? "talkback.microphone_busy" : undefined;
        } else if (!this.isConnected || document.hidden || !this.holding) {
          return this.stopTalking();
        }
        this.reportTalkback();
      });
      this.appMic = mic;
      void mic.start(this.stateObj.entity_id);
      this.reportTalkback();
      return;
    }
    const stream = this.renderRoot.querySelector<NativeMicrophone>("ha-camera-player, ha-camera-stream");
    if (!stream?.toggleMicrophone) return;
    this.holding = true;
    const generation = this.releaseGeneration;
    this.microphone = undefined;
    void stream.toggleMicrophone().catch(() => {
      if (!this.isConnected || generation !== this.releaseGeneration) return;
      this.micError = "talkback.microphone_busy";
      this.stopTalking();
      this.reportTalkback();
    });
    // HA emits connecting synchronously, before asking for permission. If the
    // frontend contract changes, dispose of that player to cancel capture.
    if (!this.microphone) this.disableNativeMicrophone();
  }

  private disableNativeMicrophone(): void {
    this.holding = false;
    this.microphone = undefined;
    this.micError = "talkback.native_unavailable";
    this.streamGeneration++;
    this.reportTalkback();
  }

  public stopTalking(): void {
    if (this.live) return this.live.player.stopTalking();
    this.holding = false;
    this.releaseGeneration++;
    if (this.appMic) {
      const mic = this.appMic;
      mic.stop();
      this.appMic = undefined;
      this.reportTalkback();
    }
    if (this.micInUse()) {
      const owner = this.microphone!;
      void owner.toggleMicrophone().catch(() => {
        if (this.isConnected && this.microphone === owner) this.disableNativeMicrophone();
      });
    }
  }

  private unwatchConnection(): void {
    this.watchedConnection?.removeEventListener?.("disconnected", this.handleDisconnect);
    this.watchedConnection = undefined;
  }

  private handleDisconnect = (): void => {
    this.stopTalking();
    this.dispatchEvent(new Event("native-live-resume"));
  };

  protected updated(changed: Map<PropertyKey, unknown>): void {
    if (!this.isConnected) return;
    const previous = changed.get("stateObj") as HassEntity | undefined;
    if (this.appMic && (!this.nativeTalkback || changed.has("appBridge")
      || (previous && previous.entity_id !== this.stateObj?.entity_id))) this.stopTalking();
    if (changed.has("appBridge") && this.nativeTalkback && !this.live) this.reportTalkback();
    const root = this.persistentLive && !this.useLocalPlayer && applicationRoot();
    if (root && this.renderRoot.querySelector("video")) {
      this.attachLive(root);
      return;
    }
    if (this.live) this.releaseLive();
    if (this.nativeTalkback && this.connection !== this.watchedConnection) {
      const replaced = Boolean(this.watchedConnection);
      this.unwatchConnection();
      this.watchedConnection = this.connection;
      this.connection?.addEventListener?.("disconnected", this.handleDisconnect);
      if (replaced || this.connection?.connected === false) this.handleDisconnect();
    }
    if (!this.nativeAvailable) return;
    if (this.useViewer) {
      const player = this.renderRoot.querySelector<LitElement>("ha-camera-player");
      if (player) void this.bindViewer(player);
      return;
    }
    const stream = this.renderRoot.querySelector(NATIVE_TAG) as HTMLElement | null;
    if (!stream) return;
    this.attachEventListeners(stream);
  }

  private async bindViewer(player: LitElement): Promise<void> {
    await player.updateComplete;
    if (!this.isConnected || player !== this.renderRoot.querySelector("ha-camera-player")) return;
    const stream = player.shadowRoot?.querySelector<HTMLElement>(NATIVE_TAG);
    if (stream) {
      this.watchControls(player);
      this.attachEventListeners(stream);
      return;
    }
    // A changed or opaque HA player cannot support the adapter's safety
    // and teardown hooks. Fall back before reporting it usable.
    this.stopTalking();
    this.unwatchControls();
    this.useViewer = false;
    this.dispatchEvent(new CustomEvent("native-viewer", { detail: false }));
    this.requestUpdate();
  }

  // Keep the HA action and its stream subscription intact. If the player
  // changes its structure, leave its own badge alone and use plain text.
  private static readonly badgeSelector = ".overlay > .row:first-child > ha-camera-stream-badge";

  public showStreamInfo(): void {
    this.controlsPlayer?.shadowRoot?.querySelector<HTMLElement>(`.player > ${RingViewNativeCameraAdapter.badgeSelector}`)?.click();
  }

  private watchControls(player: HTMLElement): void {
    if (player === this.controlsPlayer) return;
    this.unwatchControls();
    const root = player.shadowRoot;
    if (!root) return;
    this.controlsPlayer = player;
    const style = document.createElement("style");
    // Reserve the badge's space so zoom stays on the right. HA's own
    // fullscreen player has no Ring View toolbar and keeps its badge.
    style.textContent = `
      :host([data-rv-talk-handover]) .player > ha-icon-button.control.pinned.play {
        display: none;
      }
      .player:not(.fullscreen) > ${RingViewNativeCameraAdapter.badgeSelector} {
        visibility: hidden;
        pointer-events: none;
      }
    `;
    root.append(style);

    let hasInfo = false;
    let group: Element | null = null;
    const measure = () => {
      if (this.controlsPlayer !== player || !player.isConnected) return;
      const frame = this.getBoundingClientRect();
      const controls = group?.getBoundingClientRect();
      this.dispatchEvent(new CustomEvent("native-controls-layout", {
        detail: controls ? {
          room: controls.left - frame.left - 16,
          next: controls.bottom - frame.top + 6,
        } : null,
      }));
    };
    const resize = window.ResizeObserver ? new ResizeObserver(measure) : undefined;
    this.releaseControls = () => {
      resize?.disconnect();
      style.remove();
      if (hasInfo) this.dispatchEvent(new CustomEvent("native-info-available", { detail: false }));
      this.dispatchEvent(new CustomEvent("native-controls-layout", { detail: null }));
    };
    const sync = () => {
      if (this.controlsPlayer !== player || !player.isConnected) return;
      const surface = root.querySelector(".player");
      this.setControlsHidden(Boolean(surface?.classList.contains("idle") && surface.querySelector(".overlay")));
      const badge = surface?.querySelector(`:scope > ${RingViewNativeCameraAdapter.badgeSelector}`);
      if (hasInfo !== !!badge) {
        hasInfo = !!badge;
        this.dispatchEvent(new CustomEvent("native-info-available", { detail: hasInfo }));
      }
      const controls = badge?.nextElementSibling ?? null;
      if (group !== controls) {
        resize?.disconnect();
        group = controls;
        if (group) resize?.observe(group);
        resize?.observe(player);
        measure();
      }
    };
    this.controlsObserver = new MutationObserver(sync);
    this.controlsObserver.observe(root, {
      attributes: true, attributeFilter: ["class"], childList: true, subtree: true,
    });
    sync();
  }

  private setControlsHidden(hidden: boolean): void {
    if (this.controlsHidden === hidden) return;
    this.controlsHidden = hidden;
    this.dispatchEvent(new CustomEvent("native-controls-hidden", { detail: hidden }));
  }

  private unwatchControls(): void {
    this.clearPlayGuard();
    this.controlsObserver?.disconnect();
    this.controlsObserver = undefined;
    this.releaseControls?.();
    this.releaseControls = undefined;
    this.controlsPlayer = undefined;
    this.setControlsHidden(false);
  }

  private async loadNativeComponent(): Promise<void> {
    const eligible = this.expandedLive && !this.muted && this.fitMode === "contain";
    if (eligible) {
      // ha-camera-stream may be registered long before the More Info module.
      // Gate the first render so opening the dialog never starts two streams.
      this.nativeAvailable = false;
    }
    const available = await ensureNativeCameraAvailable();
    if (!this.isConnected) return;
    if (!available) {
      this.dispatchFailure("component-unavailable");
      return;
    }
    // Decide once per session. A late module registration must never swap
    // a playing stream or undo a user's audio choice.
    if (eligible) {
      if (!customElements.get("ha-camera-player")) {
        let timer: number | undefined;
        try {
          await Promise.race([
            window.loadCardHelpers?.().then(async helpers => {
              if (!helpers.importMoreInfoControl) return;
              // HA starts a dynamic import and returns void. Its return value
              // does not tell us when the player is registered.
              await helpers.importMoreInfoControl("camera");
              await customElements.whenDefined("ha-camera-player");
            }),
            new Promise<void>(resolve => { timer = window.setTimeout(resolve, 3000); }),
          ]);
        } catch {
          // Older frontends can still render the bare camera stream.
        } finally {
          window.clearTimeout(timer);
        }
      }
      if (!this.isConnected) return;
      const player = customElements.get("ha-camera-player");
      this.useViewer = Boolean(player && typeof player.prototype.toggleMicrophone === "function");
      if (this.useViewer) this.dispatchEvent(new CustomEvent("native-viewer", { detail: true }));
    }
    this.nativeAvailable = true;
    await this.updateComplete;
  }

  private attachEventListeners(stream: HTMLElement): void {
    const root = stream.shadowRoot;
    stream.style.setProperty("--ring-view-native-fit-mode", this.fitMode);
    if (stream === this.eventHost && root === this.eventRoot) {
      if (root) this.prepareNativeRoot(root);
      this.detectReadyMedia(root ?? undefined);
      return;
    }
    this.detachEventListeners();
    this.eventHost = stream;
    stream.addEventListener("click", this.handleSurfaceClick, true);
    stream.addEventListener("load", this.handleNativeLoad, true);
    stream.addEventListener("streams", this.handleStreams as EventListener, true);
    if (!root) return;
    this.eventRoot = root;
    root.addEventListener("streams", this.handleStreams as EventListener, true);
    root.addEventListener("load", this.handleShadowLoad, true);
    this.mediaObserver = new MutationObserver(() => {
      this.prepareNativeRoot(root);
      this.detectReadyMedia(root);
    });
    this.mediaObserver.observe(root, { childList: true, subtree: true });
    this.prepareNativeRoot(root);
    this.detectReadyMedia(root);
  }

  private observeNativeMedia(root: ShadowRoot): void {
    const roots: ShadowRoot[] = [root];
    const visited = new Set<ShadowRoot>();
    while (roots.length > 0) {
      const current = roots.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      if (current.host.localName === "ha-web-rtc-player") {
        this.prepareReconnectIndicator(current);
      }
      this.mediaObserver?.observe(current, { childList: true, subtree: true });
      current.querySelectorAll("*").forEach((element) => {
        if (
          (element instanceof HTMLImageElement || element instanceof HTMLVideoElement)
          && !this.observedMedia.has(element)
        ) {
          this.observedMedia.add(element);
          if (element instanceof HTMLVideoElement) {
            for (const name of restartEvents) {
              element.addEventListener(name, this.observeRestart);
            }
          }
          element.addEventListener("load", this.handleObservedMediaDimensions);
          element.addEventListener("loadedmetadata", this.handleObservedMediaDimensions);
          element.addEventListener("loadeddata", this.handleObservedMediaDimensions);
          element.addEventListener("resize", this.handleObservedMediaDimensions);
          element.addEventListener("error", this.handleObservedMediaDimensions);
        }
        if (element.shadowRoot) roots.push(element.shadowRoot);
      });
    }
  }

  private prepareReconnectIndicator(root: ShadowRoot): void {
    if (root.getElementById(RECONNECT_STYLE_ID)) return;
    // HA already retains the last frame in the video poster. Suppress only
    // the known reconnect overlay in this card, including on WebKit.
    const style = document.createElement("style");
    style.id = RECONNECT_STYLE_ID;
    style.textContent = `
      video#remote-stream:not(:fullscreen) + .reconnecting:has(> ha-spinner) {
        display: none !important;
      }
    `;
    if (isChromium()) {
      style.textContent += `
        video#remote-stream[controls]:not(:fullscreen):is([data-rv-restarting], :has(+ .reconnecting > ha-spinner))::-webkit-media-controls {
          ${reconnectMask.cssText}
        }
      `;
    }
    root.append(style);
  }

  private prepareNativeRoot(root: ShadowRoot): void {
    if (this.useViewer) return;
    if (root.getElementById(NATIVE_LAYOUT_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = NATIVE_LAYOUT_STYLE_ID;
    style.textContent = `
      :host {
        display: block;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
      }

      img,
      ha-mjpeg-player,
      ha-hls-player,
      ha-web-rtc-player {
        display: block;
        width: 100% !important;
        height: 100% !important;
        min-width: 0;
        min-height: 0;
        object-fit: var(--ring-view-native-fit-mode, cover) !important;
      }

      ha-web-rtc-player {
        --video-max-height: 100%;
      }
    `;
    root.append(style);
  }

  private unobserveMedia = (media: HTMLImageElement | HTMLVideoElement): void => {
    if (media instanceof HTMLVideoElement) {
      for (const name of restartEvents) {
        media.removeEventListener(name, this.observeRestart);
      }
    }
    media.removeEventListener("load", this.handleObservedMediaDimensions);
    media.removeEventListener("loadedmetadata", this.handleObservedMediaDimensions);
    media.removeEventListener("loadeddata", this.handleObservedMediaDimensions);
    media.removeEventListener("resize", this.handleObservedMediaDimensions);
    media.removeEventListener("error", this.handleObservedMediaDimensions);
  };

  private detachEventListeners(): void {
    this.clearPlayGuard();
    this.mediaObserver?.disconnect();
    this.mediaObserver = undefined;
    this.observedMedia.forEach(this.unobserveMedia);
    this.observedMedia.clear();
    this.lastAspectRatio = undefined;
    this.eventHost?.removeEventListener("click", this.handleSurfaceClick, true);
    this.eventHost?.removeEventListener("load", this.handleNativeLoad, true);
    this.eventHost?.removeEventListener(
      "streams",
      this.handleStreams as EventListener,
      true,
    );
    this.eventHost = undefined;
    this.clearRestartVideo();
    this.lastVideo = undefined;
    this.lastVideoSource = undefined;
    this.eventRoot?.removeEventListener(
      "streams",
      this.handleStreams as EventListener,
      true,
    );
    this.eventRoot?.removeEventListener("load", this.handleShadowLoad, true);
    this.eventRoot = undefined;
  }

  private handleSurfaceClick = (event: MouseEvent): void => {
    if (this.useViewer || !this.passiveSurface || event.detail === 0) return;
    const rect = (this.eventHost ?? this).getBoundingClientRect();
    const controlStripHeight = this.controls ? 64 : 0;
    if (event.clientY >= rect.bottom - controlStripHeight) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  private handleNativeLoad = (event: Event): void => {
    // Home Assistant explicitly emits a CustomEvent from ha-camera-stream when
    // its MJPEG image is ready. Ignore retargeted native poster/image load events.
    if (event instanceof CustomEvent) this.handleReady();
  };

  private handleStreams = (event: Event): void => {
    if (this.handledStreamEvents.has(event)) return;
    this.handledStreamEvents.add(event);
    const detail = (event as CustomEvent<NativeMediaCapabilities>).detail;
    this.dispatchEvent(
      new CustomEvent<NativeMediaCapabilities>("native-media-capabilities", {
        detail: {
          hasAudio: detail?.hasAudio,
          hasVideo: detail?.hasVideo,
        },
        bubbles: true,
        composed: true,
      }),
    );
    if (detail?.hasVideo === true) this.handleReady();
    if (this.eventRoot) {
      this.detectReadyMedia(this.eventRoot);
    }
    // A failed HLS/WebRTC candidate is not a final camera failure. Home
    // Assistant may immediately fall back to another native renderer (most
    // importantly MJPEG for Ring recordings). The enclosing
    // ha-camera-stream reports that fallback with its own `load` event.
  };

  private handleShadowLoad = (event: Event): void => {
    if (event.target instanceof HTMLImageElement) {
      this.detectReadyMedia(this.eventRoot);
    }
  };

  private detectReadyMedia(root?: ShadowRoot): void {
    if (!root) return;
    this.observeNativeMedia(root);
    const images: HTMLImageElement[] = [];
    const videos: HTMLVideoElement[] = [];
    this.observedMedia.forEach((media) => {
      if (!media.isConnected) {
        this.unobserveMedia(media);
        this.observedMedia.delete(media);
        return;
      }
      if (!this.useViewer && media instanceof HTMLImageElement && media.complete && media.naturalWidth > 0) {
        this.handleReady();
      }
      if (aspectRatioFromMedia(media) === undefined) return;
      if (media instanceof HTMLVideoElement) {
        if (!media.error) videos.push(media);
      } else {
        images.push(media);
      }
    });
    this.notifyVideoChange();
    // Native players often keep a poster image beside the actual video. Once
    // video metadata exists it is authoritative; a later poster load must not
    // pull Automatic back to the poster's shape. The newest candidate wins
    // during Home Assistant's renderer replacement/fallback transitions.
    const host = this.eventHost as NativeStream | undefined;
    const native = host?.videoElement;
    const size = host?.pictureSize;
    if (size && size.width > 0 && size.height > 0 && Number.isFinite(size.width / size.height)) {
      this.reportRatio(size.width / size.height, native ? "video" : "image");
    } else {
      const preferred = native && videos.includes(native) ? native : videos.at(-1) ?? images.at(-1);
      if (preferred) this.reportMediaAspectRatio(preferred);
    }
    if (this.useViewer && (this.pictureSource?.video.readyState ?? 0) >= 2) {
      this.handleReady();
    }
  }

  private handleObservedMediaDimensions = (event: Event): void => {
    if (
      (event.currentTarget instanceof HTMLImageElement
        || event.currentTarget instanceof HTMLVideoElement)
      && this.observedMedia.has(event.currentTarget)
    ) {
      this.detectReadyMedia(this.eventRoot);
    }
  };

  private reportMediaAspectRatio(
    media: HTMLImageElement | HTMLVideoElement,
  ): void {
    const aspectRatio = aspectRatioFromMedia(media);
    this.reportRatio(aspectRatio, media instanceof HTMLVideoElement ? "video" : "image");
  }

  private reportRatio(aspectRatio: number | undefined, kind: "video" | "image"): void {
    if (
      aspectRatio === undefined
      || (this.lastAspectRatio?.kind === kind
        && aspectRatiosMatch(this.lastAspectRatio.ratio, aspectRatio))
    ) {
      return;
    }
    this.lastAspectRatio = { ratio: aspectRatio, kind };
    this.dispatchEvent(mediaAspectRatioEvent(aspectRatio, kind));
  }

  private handleReady = (): void => {
    if (this.ready) return;
    this.ready = true;
    if (this.nativeTalkback) this.reportTalkback();
    this.dispatchEvent(
      new CustomEvent("native-media-ready", { bubbles: true, composed: true }),
    );
  };

  private dispatchFailure(reason: NativeAdapterFailure): void {
    this.dispatchEvent(
      new CustomEvent<NativeAdapterFailure>("native-media-error", {
        detail: reason,
        bubbles: true,
        composed: true,
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ring-view-native-camera-adapter": RingViewNativeCameraAdapter;
  }
}
