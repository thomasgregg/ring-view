import { bothModes, primary, stillOnly } from "./utilities/camera-resolver";
import {
  mdiAlertCircleOutline,
  mdiCameraOutline,
  mdiCheckCircleOutline,
  mdiContentSaveOutline,
  mdiDownload,
  mdiDoorClosed,
  mdiDoorOpen,
  mdiLoading,
  mdiLockOpenVariantOutline,
  mdiMicrophone,
  mdiMicrophoneOff,
  mdiPictureInPictureBottomRight,
  mdiPictureInPictureBottomRightOutline,
  mdiPlay,
} from "@mdi/js";
import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { keyed } from "lit/directives/keyed.js";
import { styleMap } from "lit/directives/style-map.js";
import { customElement, property, state } from "lit/decorators.js";
import "./activity-time";
import { aspectRatioCss, aspectRatioNumber } from "./config";
import {
  RING_ALERT_DURATION_MS,
  RING_VIEW_DIALOG_TAG,
  registerActiveRingViewDialog,
  conflictingViewer,
  showRingViewDialog,
  type RingViewDialogParams,
  unregisterActiveRingViewDialog,
} from "./dialog-controller";
import {
  actionLabels,
  localize,
  type TranslationKey,
} from "./localize";
import "./media/native-camera-adapter";
import "./media/ring-webrtc-player";
import type {
  NativeAdapterFailure,
  NativeMediaCapabilities,
  NativeTalkbackState,
  RingViewNativeCameraAdapter,
} from "./media/native-camera-adapter";
import type {
  RingWebRtcStatus,
  RingViewRingWebRtcPlayer,
} from "./media/ring-webrtc-player";
import { hasRingTalkbackFallback, resolveTalkbackProvider, type ActiveTalkback } from "./media/talkback-provider";
import { TapForPicture } from "./media/mjpeg-picture";
import { PictureInPicture, supportsPictureInPicture } from "./media/picture-in-picture";
import { posterUrl } from "./media/poster-provider";
import { dashboardHeader, modeSwitch, openLivePrompt, ringIndicator, viewerHeader } from "./dashboard-controls";
import { dialogStyles } from "./styles";
import type {
  CameraMode,
  DashboardStart,
  HassEntity,
  HomeAssistant,
  NormalizedConfig,
} from "./types";
import { activityEntityId, resolveActivityTimestamp } from "./utilities/activity-time";
import { doorbellPressedAt, isDoorbellRingTransition } from "./utilities/doorbell";
import {
  aspectRatioFromMedia,
  aspectRatiosMatch,
  mediaAspectRatioEvent,
  type MediaAspectRatioDetail,
} from "./utilities/media-aspect-ratio";
import {
  entityIsUnavailable,
  friendlyName,
  supportsLockOpen,
} from "./utilities/entity-validation";
import { saveMode } from "./utilities/mode-storage";
import {
  buildSnapshotFilename,
  findRingMqttSnapshotButton,
  isRingMqttSnapshotSource,
  selectSnapshotEntityId,
  snapshotCaptureMarker,
} from "./utilities/snapshot";
import {
  isRingMqttEventSelect,
  newestRingMqttRecordingSelection,
  recordingPosterRevision,
  recordingPosterEntityId,
  recordingEventMarker,
  recordingSourceMarker,
  recordingUrl,
  recordingUrlIsReady,
  transcodedRecordingOption,
} from "./utilities/recording-source";
import {
  createRingViewUrl,
  currentUrl,
  decodeRingViewUrl,
  rememberedViewer,
  rememberViewer,
  viewerIdentity,
  removeRingViewUrl,
  replaceCurrentUrl,
  ringViewUrlMatchesConfig,
} from "./utilities/dialog-url";
import { StreamLifecycle } from "./utilities/stream-lifecycle";

type MediaStatus =
  | "idle"
  | "awaiting-resume"
  | "playback-blocked"
  | "pending"
  | "retrying"
  | "ready"
  | "error"
  | "compatibility";
type DoorActionStatus = "idle" | "holding" | "working" | "success" | "error";
type SnapshotActionStatus = "idle" | "working" | "success" | "error";
type DoorContactState = "open" | "closed" | "unknown";
type ViewerFeedbackSource = "download" | "door" | "snapshot" | "session" | "pip";
interface ViewerFeedback {
  source: ViewerFeedbackSource;
  message: string;
  kind: "status" | "error";
}
const LIVE_TIMEOUT_SECONDS = 20;
const LIVE_RETRY_DELAY_MS = 2_500;
const DOOR_HOLD_DURATION_MS = 1_600;
// A viewer can be replaced while the service call is still in flight.
const pendingDoors = new WeakMap<object, Set<string>>();
const doorChanges = new EventTarget();
const DOOR_SUCCESS_DURATION_MS = 2_000;
const DOOR_ERROR_DURATION_MS = 3_000;
const SNAPSHOT_SUCCESS_DURATION_MS = 2_000;
const SNAPSHOT_ERROR_DURATION_MS = 3_000;
const SNAPSHOT_REFRESH_TIMEOUT_MS = 15_000;
// Ring-MQTT checks selected events on a roughly minute-long cadence. Give a
// newly selected/transcoding event one complete refresh cycle before failing.
const RECORDING_REFRESH_TIMEOUT_MS = 70_000;
const RECORDING_UNCHANGED_SETTLE_MS = 1_250;

type SnapshotUpdateResult = "updated" | "timeout" | "cancelled";
type RecordingUpdateResult =
  | "updated"
  | "unchanged"
  | "timeout"
  | "failed"
  | "cancelled";

function snapshotErrorKey(error: unknown): TranslationKey {
  const message = error instanceof Error
    ? error.message.toLowerCase()
    : String(error).toLowerCase();
  if (/timeout|timed out/.test(message)) return "snapshot.timeout";
  if (/unauthorized|forbidden|permission denied/.test(message)) {
    return "snapshot.permission_failed";
  }
  if (
    /cannot write|can't write|no access to path|read-only|readonly/.test(message)
  ) {
    return "snapshot.write_failed";
  }
  if (/connection|websocket|service api unavailable/.test(message)) {
    return "snapshot.connection_failed";
  }
  if (/no image|could not provide|not supported|snapshot unavailable/.test(message)) {
    return "snapshot.camera_failed";
  }
  if (/refresh control unavailable/.test(message)) {
    return "snapshot.refresh_unavailable";
  }
  return "snapshot.failed";
}

@customElement(RING_VIEW_DIALOG_TAG)
export class RingViewDialog extends LitElement {
  public static styles = dialogStyles;

  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ attribute: false }) public config?: NormalizedConfig;
  @property({ type: Boolean, reflect: true }) public open = false;
  @property({ type: Boolean, reflect: true }) public inline = false;
  @property({ attribute: false }) public dashboardPoster?: string;

  private get showControls(): boolean {
    return !this.inline || Boolean(this.config?.dashboard_controls);
  }

  @property({ type: Boolean, reflect: true }) public minimized = false;
  private managedPicture = false;
  private cardId?: string;
  private unscopedRestore = false;
  @state() private doorRestoreBlocked = false;

  @state() private ringing = false;
  @state() private loadedPoster?: string;
  @state() private mode: CameraMode = "last_recording";
  @state() private nativeViewer = false;
  @state() private nativeControlsHidden = false;
  @state() private visitorHovered = false;
  @state() private waitingForCamera = false;
  private cameraWaitTimer?: number;
  private inlineLiveSession?: number;
  private inlineLiveTimer?: number;
  @state() private nativeRestarting = false;
  @state() private liveDisconnected = false;
  @state() private mediaStatus: MediaStatus = "idle";
  @state() private session = 0;
  @state() private suspended = false;
  @state() private recordingMuted = false;
  @state() private recordingStarted = true;
  @state() private liveMuted = true;
  @state() private liveHasAudio?: boolean;
  @state() private recordingVideoFailed = false;
  @state() private recordingPreparationActive = false;
  @state() private recordingFailureDetail?: string;
  @state() private retryCount = 0;
  @state() private statusAnnouncement = "";
  @state() private activeTalkback: ActiveTalkback | "detecting" = "none";
  @state() private talkbackReason?: TranslationKey;
  @state() private talkbackReady = false;
  @state() private talkbackRequesting = false;
  @state() private talkbackTalking = false;
  @state() private doorActionStatus: DoorActionStatus = "idle";
  @state() private snapshotActionStatus: SnapshotActionStatus = "idle";
  @state() private snapshotFeedbackMessage?: string;
  @state() private feedbackBySource: Partial<Record<ViewerFeedbackSource, ViewerFeedback>> = {};
  @state() private inlineStarted = true;
  @state() private autoAspectRatio?: number;

  @state() private menuOpen = false;
  @state() private download?: AbortController;
  private downloadFeedbackTimer?: number;

  private lifecycle = new StreamLifecycle();
  private autoAspectRatioSource?: "poster" | "media" | "held";
  private opener?: HTMLElement;
  private returnUrl?: string;
  private ringAlertTimer?: number;
  private ringingUntil?: number;
  private lastDoorbellEntity?: HassEntity;
  // Playback belongs to an element, not the dialog: every replacement video
  // needs its own attempt, while repeated canplay events must not replay it.
  private activeClip?: { key: string; url: string; event?: string };
  private waitingForClipUrl = false;
  private supersededClipUrl?: string;
  private readonly recordingPlayback = new WeakSet<HTMLVideoElement>();
  private recordingPlaybackRetriedSource?: string;
  private automaticLiveRetry = true;
  private automaticLiveRecovery?: "waiting" | "attempting";
  private recoveryConnection?: HomeAssistant["connection"];
  private pageUnloading = false;
  private talkPointerId?: number;
  private talkKey?: string;
  private doorPointerId?: number;
  private doorKeyboardPressed = false;
  private doorHoldTimer?: number;
  private doorFeedbackTimer?: number;
  private doorActionToken = 0;
  private snapshotFeedbackTimer?: number;
  private snapshotActionToken = 0;
  private pendingSnapshotUpdate?: {
    entityId: string;
    baseline?: number;
    timer: number;
    resolve: (result: SnapshotUpdateResult) => void;
  };
  private recordingRefreshAttempted = false;
  private recordingTranscodeFallbackAttempted = false;
  private newestRecordingMarker?: string;
  private recordingRefreshToken = 0;
  private pendingRecordingUpdate?: {
    entityId: string;
    baseline?: string;
    option: string;
    url?: string;
    event?: string;
    requireNewEvent: boolean;
    timer: number;
    settleTimer?: number;
    resolve: (result: RecordingUpdateResult) => void;
  };
  private inlineVisible = false;
  private inlineActive = false;

  public showDialog(params: RingViewDialogParams): void {
    if (!this.hass) return;
    if (params.resumePicture && this.minimizedFor(params.config)) {
      this.setMinimized(false);
      this.returnUrl = params.returnUrl;
      this.syncUrl();
      void this.updateComplete.then(() => this.focusInitialControl());
      return;
    }
    // Defend against matching cards that dispatch restore requests before the
    // first asynchronous Home Assistant show-dialog request finishes.
    if (params.restored && this.isOpenFor(params)) {
      this.adoptRestoredDialog(params);
      this.syncUrl();
      return;
    }
    if (this.open) this.finishClose(false, false);
    this.inline = false;
    this.config = params.config;
    this.cardId = params.restored ? params.cardId : rememberViewer(params.config);
    this.unscopedRestore = Boolean(params.restored && params.cardId === undefined);
    this.doorRestoreBlocked = Boolean(params.restored && params.cardId !== undefined
      && rememberedViewer(params.cardId) !== viewerIdentity(params.config));
    this.checkRestoreAccess();
    this.resetAutoAspectRatio();
    this.opener = params.opener;
    this.returnUrl = params.returnUrl ?? removeRingViewUrl(currentUrl());
    this.mode = bothModes(this.config) ? params.mode : this.config.recording_entity ? "last_recording" : "live";
    // The Companion app's replacement Web View has no fresh user gesture, and
    // its default WebKit policy requires one for audible autoplay. Match the
    // native camera recovery path by restoring the picture muted; a normal
    // user-opened Live view still follows the configured audio preference.
    this.liveMuted = params.restored && this.mode === "live"
      ? true
      : this.config.live_muted;
    this.recordingStarted = this.mode === "live" || this.config.fullscreen_autoplay_recording;
    this.resetMediaAttempt();
    this.automaticLiveRetry = !params.restored;
    this.pageUnloading = false;
    this.suspended = false;
    this.statusAnnouncement = "";
    this.resetVisitorActions();
    this.resetSnapshotAction();
    this.lastDoorbellEntity = this.config.doorbell_entity
      ? this.hass.states[this.config.doorbell_entity]
      : undefined;
    this.setRingingUntil(params.ringingUntil);
    this.open = true;
    registerActiveRingViewDialog(this);
    this.syncUrl();
    this.attachGlobalListeners();
    if (params.restored && this.mode === "live") {
      this.prepareAutomaticLiveResume();
    } else {
      this.startMedia();
    }
    void this.updateComplete.then(() => this.focusInitialControl());
  }

  public showInline(params: {
    config: NormalizedConfig;
    mode: CameraMode;
    start: DashboardStart;
    aspectRatio?: number;
    ringingUntil?: number;
  }): void {
    if (!this.hass) return;
    if (this.inline && this.open && this.config === params.config) {
      this.setRingingUntil(params.ringingUntil);
      return;
    }
    if (this.open) this.finishClose(false, false);
    this.inline = true;
    this.doorRestoreBlocked = this.unscopedRestore = false;
    this.config = params.config;
    this.resetAutoAspectRatio(params.aspectRatio);
    this.mode = params.start === "live"
      ? "live"
      : params.start === "last_recording"
        ? "last_recording"
        : params.mode;
    this.liveMuted = this.config.dashboard_live_muted;
    this.inlineStarted = params.start !== "on_demand";
    this.recordingStarted = this.mode === "live" || this.inlineStarted;
    this.resetMediaAttempt();
    this.automaticLiveRetry = true;
    this.pageUnloading = false;
    this.suspended = !this.inlineActive;
    this.statusAnnouncement = "";
    this.resetVisitorActions();
    this.resetSnapshotAction();
    this.lastDoorbellEntity = this.config.doorbell_entity
      ? this.hass.states[this.config.doorbell_entity]
      : undefined;
    this.setRingingUntil(params.ringingUntil);
    this.open = true;
    this.attachGlobalListeners();
    if (this.inlineStarted && this.inlineActive) this.startMedia();
  }

  public setInlineVisible(visible: boolean): void {
    this.inlineVisible = visible;
    this.updateInlineActivity();
  }

  public stopInline(): void {
    if (this.inline) this.finishClose(false, false);
  }

  public checkRestoreAccess(): void {
    if (this.unscopedRestore && this.config && conflictingViewer(this.config)) {
      this.doorRestoreBlocked = true;
      this.cancelDoorHold();
    }
  }

  public isOpenFor(params: RingViewDialogParams): boolean {
    return Boolean(
      this.open
      && this.config
      && this.config.live_entity === params.config.live_entity
      && this.config.recording_entity === params.config.recording_entity
      && (this.unscopedRestore || viewerIdentity(this.config) === viewerIdentity(params.config))
      && this.mode === params.mode,
    );
  }

  public adoptRestoredDialog(params: RingViewDialogParams): void {
    if (params.opener) this.opener = params.opener;
    if (
      params.ringingUntil !== undefined
      && params.ringingUntil > Date.now()
      && (this.ringingUntil === undefined || params.ringingUntil > this.ringingUntil)
    ) {
      this.setRingingUntil(params.ringingUntil);
    }
  }

  public closeDialog(): boolean {
    // The modal has already been dismissed. HA may still close dialogs
    // during navigation while the history change is pending.
    if (this.minimized && this.pip.active) return true;
    this.finishClose();
    return true;
  }

  public close(): void {
    this.finishClose();
  }

  private readonly refreshDoor = () => {
    if (this.config?.door_entity) this.requestUpdate();
  };

  public connectedCallback(): void {
    super.connectedCallback();
    doorChanges.addEventListener("change", this.refreshDoor);
  }

  public disconnectedCallback(): void {
    doorChanges.removeEventListener("change", this.refreshDoor);
    if (this.inline && this.mode === "live" && this.pip.active && !this.pageUnloading) {
      const entity = this.activeEntity();
      if (entity && !entityIsUnavailable(entity)) {
        this.pip.handoff(entity, this.hass?.connection, localize(this.hass, "viewer.connecting_live"));
      }
    }
    this.finishClose(false, false);
    super.disconnectedCallback();
  }

  public minimizedFor(config: NormalizedConfig): boolean {
    return this.minimized && this.open && !!this.config && viewerIdentity(this.config) === viewerIdentity(config);
  }

  public returnPicture(): void {
    if ((this.inline || this.minimized) && this.pip.active) void this.pip.toggle();
  }

  private setMinimized(value: boolean): void {
    if (this.minimized === value) return;
    if (value) this.dismissMenu(false);
    this.minimized = value;
    document.dispatchEvent(new Event("ring-view-picture-changed"));
  }

  private minimizeForPicture(): void {
    if (this.inline || !this.open || this.minimized) return;
    this.managedPicture = history.state?.dialog === RING_VIEW_DIALOG_TAG;
    this.setMinimized(true);
    // HA keeps a persistent dialog mounted. Return its history entry and
    // keyboard focus without disposing the player or restarting the inline feed.
    if (this.returnUrl && this.config && ringViewUrlMatchesConfig(decodeRingViewUrl(), this.config)) {
      replaceCurrentUrl(this.returnUrl, null);
    }
    if (this.managedPicture) this.notifyDialogClosed();
    if (this.opener?.isConnected) this.opener.focus({ preventScroll: true });
  }

  private leavePicture(removed: boolean): void {
    if (!this.open) return;
    if (this.inline) {
      if (!this.pageUnloading && this.mediaStatus === "ready") this.updateInlineActivity();
      return;
    }
    if (!this.minimized || !this.config) return;
    // The system event has no exit reason. Never steal focus from another
    // dashboard or dialog, nor reopen a failed or replaced camera.
    if (removed || this.pageUnloading || document.hidden || !this.isConnected
      || this.mediaStatus !== "ready" || currentUrl() !== this.returnUrl
      || (history.state?.dialog && history.state.dialog !== RING_VIEW_DIALOG_TAG)) {
      this.finishClose(false, false);
      return;
    }
    if (this.managedPicture) {
      showRingViewDialog(this.opener?.isConnected ? this.opener : this, {
        config: this.config, mode: this.mode, opener: this.opener, resumePicture: true,
      });
    } else {
      this.setMinimized(false);
      this.syncUrl();
      void this.updateComplete.then(() => this.focusInitialControl());
    }
  }

  private pipFeedbackTimer?: number;
  private readonly pip = new PictureInPicture(
    () => this.requestUpdate(),
    () => {
      this.cancelDoorHold();
      this.cancelTalkPress();
      this.renderRoot.querySelector("ring-view-ring-webrtc-player")?.releaseMicrophone();
      this.clearViewerFeedback("pip");
      this.minimizeForPicture();
    },
    (removed) => this.leavePicture(removed),
    (error) => {
      const retry = error instanceof TapForPicture;
      const message = localize(this.hass, retry ? "viewer.pip_tap_again" : "viewer.pip_failed");
      this.setViewerFeedback("pip", message, retry ? "status" : "error");
      window.clearTimeout(this.pipFeedbackTimer);
      this.pipFeedbackTimer = window.setTimeout(() => this.clearViewerFeedback("pip"), 3000);
    },
  );

  private syncPictureSource = (): void => {
    if (!this.open || !this.isConnected || this.mediaStatus !== "ready") {
      this.pip.reset();
      return;
    }
    const native = this.renderRoot.querySelector("ring-view-native-camera-adapter");
    const video = this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback")
      ?? this.renderRoot.querySelector("ring-view-ring-webrtc-player")?.videoElement;
    this.pip.bind(
      native?.pictureSource ?? (video ? { video } : undefined),
      this.showControls && this.mode === "last_recording" && this.config?.show_pip_button ? this.renderRoot : undefined,
    );
  };

  private shouldShowPictureAction(): boolean {
    if (!this.showControls || this.nativeViewer || !this.config?.show_pip_button) return false;
    // HA can report ready before attaching its video. Reserve the dashboard
    // slot from the still image onward. Only an eligible video enables it.
    if (this.inline) return this.pip.visible || supportsPictureInPicture();
    if (this.mediaStatus === "ready") return this.pip.visible || this.pip.waitingForVideo;
    return (this.mediaStatus === "pending" || this.mediaStatus === "retrying"
      || this.mediaStatus === "playback-blocked" || this.recordingPreparationActive)
      && supportsPictureInPicture();
  }

  private get showSnapshotMenu(): boolean {
    return this.showControls && this.mode === "live" && !!this.config?.live_entity && !this.config.snapshotDisabled && this.config.show_snapshot_button;
  }

  private renderSnapshotTrigger() {
    const label = localize(this.hass, "snapshot.options");
    return html`<button class="icon-button more snapshot-camera ${this.inline ? "camera-control" : "chrome-action"}"
      type="button" aria-haspopup="menu" aria-expanded=${String(this.menuOpen)}
      aria-controls="viewer-menu" aria-label=${label} title=${label}
      @click=${this.toggleMenu} @keydown=${this.handleMenuTrigger}>
      ${this.icon(mdiCameraOutline)}
    </button>`;
  }

  private renderViewerHeader(title: string, showPip: boolean) {
    return viewerHeader({
      hass: this.hass, title, close: this.close, modes: this.renderModeSwitch(),
      doorbell: Boolean(this.config?.doorbell_entity) || this.ringing,
      bell: this.renderRingIndicator(),
      snapshot: this.showSnapshotMenu
        ? html`${this.renderSnapshotTrigger()}${this.renderSnapshotMenu()}` : nothing,
      pip: showPip ? this.renderPictureAction() : nothing,
    });
  }

  private renderSnapshotMenu() {
    const entityId = this.snapshotEntityId();
    const connected = this.hass?.connection?.connected !== false;
    const problem = !connected ? "snapshot.connection_failed" : !entityId ? "snapshot.unavailable" : undefined;
    const saveProblem = !this.hass?.callService ? "snapshot.connection_failed" : undefined;
    const downloadBlocked = !this.hass?.fetchWithAuth;
    const hint = problem ?? saveProblem ?? (downloadBlocked ? "snapshot.download_unavailable" : undefined);
    const working = this.snapshotActionStatus === "working";
    const disabled = !!problem || working || !!this.download;
    const preview = this.menuOpen && entityId
      ? posterUrl(this.hass!, this.hass!.states[entityId], entityId) : undefined;
    const saveLabel = this.snapshotFeedbackMessage ?? localize(this.hass,
      working ? "snapshot.saving" : problem ?? saveProblem ?? "snapshot.save_ha");
    return html`<div role="menu" id="viewer-menu"
      aria-label=${localize(this.hass, "snapshot.options")}
      aria-describedby=${hint ? "snapshot-hint" : nothing}
      ?hidden=${!this.menuOpen} @keydown=${this.handleMenuKeys}>
      <div class="snapshot-preview" role="presentation">
        ${preview ? keyed(preview, html`<img alt="" src=${preview} @error=${(e: Event) => {
          (e.currentTarget as HTMLImageElement).hidden = true;
        }}>`) : nothing}
        <span>${localize(this.hass, "snapshot.live")}</span>
      </div>
      <button type="button" role="menuitem" class="download-action"
        ?disabled=${disabled || downloadBlocked}
        @click=${this.downloadSnapshot}>
        ${this.icon(mdiDownload)}
        <span>${localize(this.hass, this.download && !working ? "snapshot.downloading" : "snapshot.download")}</span>
      </button>
      <button type="button" role="menuitem" class="snapshot-action"
        aria-label=${saveLabel} aria-busy=${String(working)} ?disabled=${disabled || !!saveProblem}
        @click=${this.takeSnapshot}>
        ${this.icon(working ? mdiLoading : mdiContentSaveOutline)}
        <span>${localize(this.hass, working ? "snapshot.saving" : "snapshot.save_ha")}</span>
      </button>
      ${hint ? html`<div class="snapshot-hint" id="snapshot-hint">${localize(this.hass, hint)}</div>` : nothing}
    </div>`;
  }

  protected updated(): void {
    // A provider can remove the last action while its menu is open.
    if (this.menuOpen && !this.renderRoot.querySelector("#viewer-menu")) {
      this.dismissMenu(false);
      this.focusInitialControl();
    }
  }

  private menuItems(): HTMLButtonElement[] {
    return Array.from(this.renderRoot.querySelectorAll<HTMLButtonElement>('#viewer-menu button:not(:disabled)'));
  }

  private dismissMenu(restore = true): void {
    if (!this.menuOpen) return;
    this.menuOpen = false;
    if (restore) this.renderRoot.querySelector<HTMLButtonElement>(".more")?.focus({ preventScroll: true });
  }

  private toggleMenu = (): void => {
    if (this.menuOpen) return this.dismissMenu();
    this.cancelDoorHold();
    this.cancelTalkPress();
    this.menuOpen = true;
    void this.updateComplete.then(() => {
      if (this.menuOpen) this.menuItems()[0]?.focus({ preventScroll: true });
    });
  };

  private handleMenuTrigger = (event: KeyboardEvent): void => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (!this.menuOpen) this.toggleMenu();
    void this.updateComplete.then(() => this.menuItems().at(event.key === "ArrowUp" ? -1 : 0)?.focus());
  };

  private handleMenuKeys = (event: KeyboardEvent): void => {
    const items = this.menuItems();
    const active = items.indexOf(event.target as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? -1
      : event.key === "ArrowDown" ? (active + 1) % items.length
      : event.key === "ArrowUp" ? active - 1 : undefined;
    if (next === undefined) return;
    event.preventDefault();
    items.at(next)?.focus();
  };

  private downloadSnapshot = async (): Promise<void> => {
    this.dismissMenu();
    const hass = this.hass;
    const entityId = this.snapshotEntityId();
    if (!this.open || this.mode !== "live" || !this.config?.show_snapshot_button
      || this.download || !hass?.fetchWithAuth || !entityId || this.snapshotActionStatus === "working") return;
    this.clearViewerFeedback("download");
    const request = new AbortController();
    this.download = request;
    let timer: number | undefined;
    try {
      if (isRingMqttSnapshotSource(hass, entityId)
        && !await this.refreshSnapshot(hass, entityId, this.snapshotActionToken)) return;
      if (this.download !== request || !this.open) return;
      timer = window.setTimeout(() => request.abort(), 15000);
      const result = await hass.fetchWithAuth(`/api/camera_proxy/${encodeURIComponent(entityId)}`, {
        signal: request.signal, cache: "no-store",
      });
      if (!result.ok) throw new Error("Snapshot unavailable");
      const image = await result.blob();
      if (this.download !== request || !this.open) return;
      if (request.signal.aborted || !image.size || !/^image\/(jpeg|png|webp)$/i.test(image.type)) {
        throw new Error("Invalid snapshot response");
      }
      const extension = image.type === "image/jpeg" ? "jpg" : image.type.slice(6);
      this.saveImage(image, buildSnapshotFilename(hass, this.config).split("/").pop()!.replace(/jpg$/, extension));
    } catch {
      if (this.download !== request || !this.open) return;
      this.downloadError("snapshot.download_failed");
    } finally {
      window.clearTimeout(timer);
      if (this.download === request) this.download = undefined;
    }
  };

  private saveImage(image: Blob, filename: string): void {
    const link = document.createElement("a");
    const url = URL.createObjectURL(image);
    try {
      link.download = filename;
      link.href = url;
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  private downloadError(key: TranslationKey): void {
    this.setViewerFeedback("download", localize(this.hass, key), "error");
    window.clearTimeout(this.downloadFeedbackTimer);
    this.downloadFeedbackTimer = window.setTimeout(() => this.clearViewerFeedback("download"), 4000);
  }

  private renderPictureAction(): TemplateResult {
    const waiting = this.mediaStatus !== "ready" || !this.pip.visible;
    const label = localize(this.hass, waiting ? "viewer.pip_waiting"
      : this.pip.active ? "viewer.pip_exit" : "viewer.pip_enter");
    return html`
      <button
        type="button"
        class=${classMap({
          "pip-action": true,
          "icon-button": true,
          "camera-control": this.inline,
          "chrome-action": !this.inline,
        })}
        title=${label}
        aria-label=${label}
        aria-pressed=${String(this.pip.active)}
        ?disabled=${waiting}
        aria-disabled=${String(waiting || this.pip.busy)}
        @pointerdown=${(event: PointerEvent) => {
          if (event.button === 0 && !waiting) this.pip.prepareRecording();
        }}
        @click=${() => {
          this.dismissMenu();
          this.syncPictureSource();
          void this.pip.toggle(this.inline && this.mode === "live");
        }}
      >
        ${this.icon(this.pip.active
          ? mdiPictureInPictureBottomRightOutline : mdiPictureInPictureBottomRight)}
      </button>
    `;
  }

  protected willUpdate(changed: PropertyValues<this>): void {
    if (this.mediaStatus !== "ready") this.pip.reset();
    else this.syncPictureSource();
    if (!this.open || !this.config) return;
    if (this.inline) this.updateLiveConfirmation();
    if (changed.has("hass")) {
      this.observePendingSnapshotUpdate();
      this.observePendingRecordingUpdate();
      this.detectDoorbellEvent(changed.get("hass") as HomeAssistant | undefined);
      if (this.prepareNewestRingMqttRecording()) return;
      this.observeClipTransition();
    }
    if (this.doorActionStatus === "holding" && this.doorActionDisabled()) this.cancelDoorHold();
    if (!changed.has("hass")) return;
    const entity = this.activeEntity();
    if (entityIsUnavailable(entity) && this.mediaStatus !== "error") {
      if (this.mode === "live" && !this.inline && !this.suspended &&
        (this.automaticLiveRecovery === "waiting" || this.liveDisconnected || this.backendStarting() ||
          this.hass?.connection?.connected === false)) {
        this.waitForCamera();
        this.tryAutomaticLiveResume();
        return;
      }
      this.clearAutomaticLiveRecovery();
      this.pip.reset();
      if (!this.open) return;
      this.lifecycle.dispose();
      this.releaseInlineLive();
      this.session = this.lifecycle.current();
      this.mediaStatus = "error";
      this.statusAnnouncement = localize(this.hass, "viewer.entity_unavailable");
    }
    this.tryAutomaticLiveResume();
  }

  protected render() {
    if (!this.open || !this.hass || !this.config) return nothing;
    const title = this.dialogTitle();
    const showTitle = !this.inline || this.config.show_name;
    const activityId = activityEntityId(this.hass, this.config);
    const badge = stillOnly(this.config) ? undefined : this.mediaBadge();
    // Keep recovery and the doorbell action clear of lower-priority feedback.
    const feedback = this.inline && (this.ringing && (this.mode !== "live" || !this.inlineStarted)
      || badge?.state === "reconnecting" || badge?.state === "disconnected"
      || this.mediaStatus === "awaiting-resume" || this.mediaStatus === "playback-blocked")
      ? nothing : this.renderFeedback();
    const showActivity = this.mode === "last_recording" && activityId
      && (this.inline || (!badge
        && (this.mediaStatus === "idle" || this.mediaStatus === "ready")))
      ? resolveActivityTimestamp(this.hass, activityId)
        !== undefined
      : false;
    const resolvedAspectRatio = aspectRatioNumber(this.config.aspect_ratio)
      ?? this.autoAspectRatio
      ?? 16 / 9;
    const pill = badge
      ? html`<span class="media-badge" data-status=${badge.state} aria-hidden="true"
          ><span>${localize(this.hass, badge.label)}</span></span>`
      : !this.inline && showActivity
        ? html`<ring-view-activity-time class="media-badge"
            .hass=${this.hass}
            .entityId=${activityId}
          ></ring-view-activity-time>`
        : nothing;
    const style = {
      "--ring-view-aspect-ratio": aspectRatioCss(
        this.config.aspect_ratio,
        this.autoAspectRatio,
      ),
      "--ring-view-dialog-height-limited-width":
        `calc((100dvh - 34px - var(--viewer-header-height, 0px)) * ${resolvedAspectRatio})`,
      "--ring-view-fit-mode": this.config.fit_mode,
    };
    const inlinePicture = this.inline && this.pip.active;
    const showPip = this.shouldShowPictureAction();
    return html`
      ${this.inline || this.minimized
        ? nothing
        : html`<div class="backdrop" @pointerdown=${this.handleBackdrop}></div>`}
      <section
        class="dialog"
        tabindex=${this.inline ? nothing : "-1"}
        ?inert=${this.minimized || inlinePicture}
        aria-hidden=${this.minimized || inlinePicture ? "true" : nothing}
        style=${styleMap(style)}
        role=${this.inline ? "region" : "dialog"}
        aria-modal=${this.inline || this.minimized ? nothing : "true"}
        aria-labelledby=${showTitle ? "ring-view-dialog-title" : nothing}
        aria-label=${showTitle
          ? nothing
          : localize(this.hass, "viewer.camera_view")}
        @keydown=${this.handleKeyDown}
        @pointerdown=${(event: PointerEvent) => {
          if (this.menuOpen && !(event.target as Element).closest("#viewer-menu, .more, .menu-dismiss")) {
            this.dismissMenu(false);
          }
        }}
      >
        ${this.inline ? nothing : this.renderViewerHeader(title, showPip)}
        <div class="body">
          ${this.renderMedia(pill, feedback)}
          ${this.inline && (feedback !== nothing || pill !== nothing)
            ? html`<div class="dashboard-status">${feedback !== nothing ? feedback : pill}</div>`
            : nothing}
          ${this.inline && (this.showControls || showTitle || showActivity || this.ringing)
            ? dashboardHeader({
                hass: this.hass, title: showTitle ? title : undefined,
                activityId: showActivity ? activityId : undefined,
                bell: this.renderRingIndicator(),
                snapshot: this.showSnapshotMenu ? this.renderSnapshotTrigger() : nothing,
                pip: showPip ? this.renderPictureAction() : nothing,
                modes: this.showControls ? this.renderModeSwitch() : nothing,
                expand: this.showControls ? this.expand : undefined,
              }) : nothing}
          ${this.inline ? this.renderVisitorActions() : nothing}
          ${this.inline && this.showSnapshotMenu ? this.renderSnapshotMenu() : nothing}
          ${this.menuOpen ? html`<div class="menu-dismiss" @click=${() => this.dismissMenu()}></div>` : nothing}
        </div>
        <div class="sr-only" aria-live="polite" aria-atomic="true">
          ${badge?.announcement ? localize(this.hass, badge.announcement)
            : this.inline && this.talkbackTalking && feedback === nothing
              ? localize(this.hass, "talkback.talking") : this.statusAnnouncement}
        </div>
      </section>
      ${inlinePicture ? html`
        <button type="button" class="picture-return" @click=${this.returnPicture}>
          ${this.icon(mdiPictureInPictureBottomRightOutline)}
          <span>${localize(this.hass, "viewer.pip_return")}</span>
        </button>` : nothing}
    `;
  }

  // A new connection (including recovery) gets one confirmation. Ordinary
  // hass updates, microphone changes and feedback must not restart it.
  private updateLiveConfirmation(): void {
    const ready = this.liveVideoReady() && this.inlineStarted;
    const session = ready ? this.session : undefined;
    // A first Talk can finish just as HA reconnects. Consume the Live
    // confirmation so it cannot flash over the picture on release.
    if (session === this.inlineLiveSession && !(this.talkbackTalking && this.inlineLiveTimer !== undefined)) return;
    this.clearLiveConfirmation();
    this.inlineLiveSession = session;
    if (session === undefined || this.talkbackTalking) return;
    this.inlineLiveTimer = window.setTimeout(() => {
      this.inlineLiveTimer = undefined;
      this.requestUpdate();
    }, 1450);
  }

  private clearLiveConfirmation(): void {
    window.clearTimeout(this.inlineLiveTimer);
    this.inlineLiveTimer = undefined;
    this.inlineLiveSession = undefined;
  }

  // Keep the compact visual label independent of detailed audio, recording
  // preparation and recovery announcements in the single polite live region.
  private mediaBadge(): {
    state: "connecting" | "reconnecting" | "loading" | "live" | "disconnected";
    label: TranslationKey;
    announcement?: TranslationKey;
  } | undefined {
    // The blocking layer owns the error message and its recovery action.
    if (this.inline && !this.waitingForCamera && (entityIsUnavailable(this.activeEntity())
      || this.mediaStatus === "error" || this.mediaStatus === "awaiting-resume")) return;
    if (this.waitingForCamera) return { state: "reconnecting", label: "viewer.badge_reconnecting" };
    if (entityIsUnavailable(this.activeEntity()) && !this.suspended && (!this.inline || this.inlineStarted)) {
      return { state: "disconnected", label: "viewer.badge_unavailable" };
    }
    if (this.nativeViewer && this.mediaStatus === "ready") return;
    if (this.suspended || (this.inline && !this.inlineStarted)
      || (this.ringing && this.mode !== "live") || entityIsUnavailable(this.activeEntity())) return;
    if (this.mode === "last_recording") {
      if (this.mediaStatus !== "pending") return;
      return {
        state: "loading", label: "viewer.badge_loading",
        announcement: this.recordingPreparationActive ? undefined : "viewer.loading_recording",
      };
    }
    if (this.mediaStatus === "error" || (this.liveDisconnected
      && ["pending", "ready", "awaiting-resume"].includes(this.mediaStatus))) {
      return {
        state: "disconnected", label: "viewer.badge_disconnected",
        announcement: this.mediaStatus === "ready" ? "talkback.temporarily_disconnected" : undefined,
      };
    }
    if (this.mediaStatus === "retrying"
      || (this.mediaStatus === "ready" && this.nativeRestarting)
      || (this.mediaStatus === "pending" && this.retryCount > 0)) {
      return { state: "reconnecting", label: "viewer.badge_reconnecting", announcement: "viewer.retrying_live" };
    }
    if (this.mediaStatus === "pending") {
      return { state: "connecting", label: "viewer.badge_connecting", announcement: "viewer.connecting_live" };
    }
    if (this.inline && this.inlineLiveTimer === undefined) return;
    if (this.mediaStatus === "ready") return {
      state: "live", label: "common.live",
    };
  }

  private renderRingIndicator(): TemplateResult | typeof nothing {
    return this.ringing ? ringIndicator(this.hass, this.ringingUntil) : nothing;
  }

  private renderModeSwitch(): TemplateResult | typeof nothing {
    if (!bothModes(this.config!)) return nothing;
    return modeSwitch(this.hass, this.mode, mode => this.selectMode(mode), this.handleTabKeyDown);
  }

  private snapshotEntityId(): string | undefined {
    return this.hass && this.config
      ? selectSnapshotEntityId(this.hass, this.config)
      : undefined;
  }

  private takeSnapshot = async (): Promise<void> => {
    this.dismissMenu();
    const hass = this.hass;
    const config = this.config;
    const entityId = this.snapshotEntityId();
    if (
      !hass
      || !config
      || !entityId
      || !this.open || this.mode !== "live" || !config.show_snapshot_button || this.download
      || this.snapshotActionStatus === "working"
    ) {
      return;
    }

    this.clearSnapshotFeedback();
    this.snapshotActionStatus = "working";
    const token = ++this.snapshotActionToken;

    try {
      if (hass.connection?.connected === false || !hass.callService) {
        throw new Error("Home Assistant service API unavailable");
      }
      if (isRingMqttSnapshotSource(hass, entityId)
        && !await this.refreshSnapshot(hass, entityId, token)) return;
      if (!this.open || token !== this.snapshotActionToken || this.snapshotEntityId() !== entityId) return;
      await hass.callService(
        "camera",
        "snapshot",
        { filename: buildSnapshotFilename(hass, config) },
        { entity_id: entityId },
      );
      this.finishSnapshot(token);
    } catch (error) {
      this.finishSnapshot(token, snapshotErrorKey(error));
    }
  };

  private async refreshSnapshot(hass: HomeAssistant, id: string, token: number): Promise<boolean> {
    const button = findRingMqttSnapshotButton(hass, id);
    if (!button || !hass.callService) throw new Error("Ring-MQTT snapshot refresh control unavailable");
    const baseline = snapshotCaptureMarker(hass, id);
    const update = this.waitForSnapshotUpdate(id, baseline);
    let timer: number | undefined;
    try {
      const [, result] = await Promise.race([
        Promise.all([hass.callService("button", "press", {}, { entity_id: button }), update]),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error("Snapshot refresh timed out")), SNAPSHOT_REFRESH_TIMEOUT_MS);
        }),
      ]);
      if (token !== this.snapshotActionToken || !this.open || result === "cancelled") return false;
      const marker = this.hass && snapshotCaptureMarker(this.hass, id);
      if (result !== "updated" || marker === undefined || (baseline !== undefined && marker <= baseline)) {
        throw new Error("Snapshot refresh timed out");
      }
      if (this.snapshotEntityId() !== id) throw new Error("Snapshot source changed");
      return true;
    } finally {
      window.clearTimeout(timer);
      if (token === this.snapshotActionToken) this.finishPendingSnapshotUpdate("cancelled");
    }
  }

  private finishSnapshot(token: number, error?: TranslationKey): void {
    if (token !== this.snapshotActionToken || !this.open) return;
    const message = localize(this.hass, error ?? "snapshot.saved");
    this.snapshotActionStatus = error ? "error" : "success";
    this.snapshotFeedbackMessage = message;
    this.setViewerFeedback("snapshot", message, error ? "error" : "status");
    this.snapshotFeedbackTimer = window.setTimeout(() => {
      if (token !== this.snapshotActionToken) return;
      this.snapshotFeedbackTimer = undefined;
      this.clearSnapshotFeedback();
    }, error ? SNAPSHOT_ERROR_DURATION_MS : SNAPSHOT_SUCCESS_DURATION_MS);
  }

  private clearSnapshotFeedback(): void {
    if (this.snapshotFeedbackTimer !== undefined) {
      window.clearTimeout(this.snapshotFeedbackTimer);
      this.snapshotFeedbackTimer = undefined;
    }
    this.snapshotFeedbackMessage = undefined;
    this.clearViewerFeedback("snapshot");
    if (["success", "error"].includes(this.snapshotActionStatus)) {
      this.snapshotActionStatus = "idle";
    }
  }

  private resetSnapshotAction(): void {
    this.dismissMenu(false);
    this.download?.abort();
    this.download = undefined;
    window.clearTimeout(this.downloadFeedbackTimer);
    this.clearViewerFeedback("download");
    this.finishPendingSnapshotUpdate("cancelled");
    this.clearSnapshotFeedback();
    this.snapshotActionToken += 1;
    this.snapshotActionStatus = "idle";
  }

  private waitForSnapshotUpdate(
    entityId: string,
    baseline?: number,
  ): Promise<SnapshotUpdateResult> {
    this.finishPendingSnapshotUpdate("cancelled");
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.finishPendingSnapshotUpdate("timeout");
      }, SNAPSHOT_REFRESH_TIMEOUT_MS);
      this.pendingSnapshotUpdate = { entityId, baseline, timer, resolve };
    });
  }

  private observePendingSnapshotUpdate(): void {
    const pending = this.pendingSnapshotUpdate;
    if (!pending || !this.hass) return;
    const marker = snapshotCaptureMarker(this.hass, pending.entityId);
    if (marker !== undefined && (pending.baseline === undefined || marker > pending.baseline)) {
      this.finishPendingSnapshotUpdate("updated");
    }
  }

  private finishPendingSnapshotUpdate(result: SnapshotUpdateResult): void {
    const pending = this.pendingSnapshotUpdate;
    if (!pending) return;
    this.pendingSnapshotUpdate = undefined;
    window.clearTimeout(pending.timer);
    pending.resolve(result);
  }

  // Reserve the native bottom row while HA loads its optional viewer.
  // Fallback players retain clearance above their browser transport.
  private get nativeLayout(): boolean {
    return this.nativeViewer || (!this.inline && this.mode === "live"
      && (this.mediaStatus === "pending" || this.mediaStatus === "retrying")
      && this.activeTalkback !== "ring_view" && Boolean(this.config?.show_pip_button)
      && !this.liveMuted && this.config?.fit_mode === "contain");
  }

  private handleVisitorHover = (event: PointerEvent): void => {
    // Touch can synthesize a sticky hover after a tap. Holds are tracked
    // independently so releasing away from the button always unpins Live.
    if (this.nativeViewer && event.pointerType === "mouse") {
      this.visitorHovered = event.type === "pointerenter";
    }
  };

  private get visitorPinned(): boolean {
    return this.talkbackTalking || this.talkbackRequesting || this.talkPointerId !== undefined
      || this.talkKey !== undefined || this.doorActionStatus !== "idle";
  }

  private get visitorIdle(): boolean {
    return this.nativeViewer && this.mediaStatus === "ready" && this.nativeControlsHidden
      && !this.visitorHovered && !this.visitorPinned;
  }

  // Preserve the stream's real state and the native badge's information
  // action. Only one secondary message can occupy the status area.
  private renderFeedback(): TemplateResult | typeof nothing {
    if (this.suspended || this.waitingForCamera || entityIsUnavailable(this.activeEntity())
      || this.mediaStatus === "error" || this.mediaStatus === "compatibility") return nothing;
    const talk = this.shouldShowTalkControl();
    let note = this.viewerFeedback;
    let passive = false;
    if (!note || note.kind !== "error") {
      if (this.doorActionStatus === "working") {
        note = { source: "door", kind: "status", message: localize(this.hass, this.doorActionLabelKey()) };
      } else if (talk && (this.talkbackRequesting || (!this.inline && this.talkbackTalking))) {
        note = { source: "session", kind: "status", message: localize(this.hass,
          this.talkbackTalking ? "talkback.talking" : "talkback.requesting_microphone") };
      } else if (!note && this.snapshotActionStatus === "working") {
        note = { source: "snapshot", kind: "status", message: localize(this.hass, "snapshot.saving") };
      } else if (!note && talk && this.talkbackReason && this.mediaStatus === "ready") {
        passive = true;
        note = { source: "session", kind: "status", message: localize(this.hass,
          this.talkbackReason === "talkback.https_required" ? "talkback.https_short" : this.talkbackReason) };
      }
    }
    if (!note) return nothing;
    const error = note.kind === "error";
    return html`<div class="status-note" data-source=${note.source}
      data-tone=${error ? "error" : passive ? "warning" : "status"}
      ?data-speaking=${note.source === "session" && this.talkbackTalking && !error}
      ?data-idle=${passive && this.visitorIdle}
      role=${error ? "alert" : "status"} aria-live=${error ? "assertive" : "polite"}
      aria-atomic="true">
      ${this.inline ? nothing : this.icon(error || passive ? mdiAlertCircleOutline : note.source === "session"
        ? mdiMicrophone : note.source === "door" ? this.doorActionIcon()
        : this.snapshotActionStatus === "success" ? mdiCheckCircleOutline : mdiCameraOutline)}
      <span id=${note.source === "door" ? "ring-view-door-feedback" : nothing}>${note.message}</span>
    </div>`;
  }

  private renderVisitorActions(): TemplateResult | typeof nothing {
    if (entityIsUnavailable(this.activeEntity()) || this.waitingForCamera) return nothing;
    const showDoor = this.shouldShowDoorControl();
    const showTalk = this.shouldShowTalkControl();
    if (!showDoor && !showTalk) return nothing;

    const doorDisabled = showDoor ? this.doorActionDisabled() : true;
    const door = actionLabels(this.hass, this.doorActionLabelKey());
    const doorIcon = this.doorActionIcon();
    const doorContactState = showDoor ? this.doorContactState() : undefined;
    const contactOpen = doorContactState === "open";
    const contactUnknown = doorContactState === "unknown";
    const contactUnknownLabel = localize(this.hass, "door.contact_unknown");
    const showActionButtonLabels = this.config?.show_action_button_labels ?? true;
    const talk = actionLabels(this.hass, this.talkbackReason ?? (
      this.talkbackRequesting ? "talkback.requesting_microphone"
        : this.talkbackTalking ? "talkback.release_to_stop"
        : this.talkbackReady ? "talkback.hold_to_talk"
        : "talkback.connecting_short"
    ));
    const doorAccessibleLabel = contactUnknown
      ? `${door.full}. ${contactUnknownLabel}`
      : door.full;

    return html`
      <div class="visitor-controls" ?data-native=${this.nativeLayout}
        @pointerenter=${this.handleVisitorHover}
        @pointerleave=${this.handleVisitorHover}
        ?data-resume=${this.mediaStatus === "playback-blocked" || this.mediaStatus === "awaiting-resume"}
        ?data-idle=${this.visitorIdle}>
        <div
          class=${classMap({
            "visitor-action-dock": true,
            "door-only": showDoor && !showTalk,
            "talk-only": showTalk && !showDoor,
            "icon-only": !showActionButtonLabels,
          })}
          role="group"
          aria-label=${localize(this.hass, "door.actions")}
        >
          ${showTalk
            ? html`
                <button
                  class=${classMap({
                    "visitor-action": true,
                    "camera-control": true,
                    "talk-action": true,
                    active: this.talkbackTalking,
                    holding: this.talkPointerId !== undefined || this.talkKey !== undefined || this.talkbackRequesting,
                  })}
                  type="button"
                  aria-label=${talk.full}
                  title=${talk.full}
                  aria-pressed=${String(this.talkbackTalking)}
                  ?disabled=${!this.talkbackReady}
                  @contextmenu=${(event: Event) => event.preventDefault()}
                  @pointerdown=${this.handleTalkPointerDown}
                  @pointerup=${this.handleTalkPointerEnd}
                  @pointercancel=${this.handleTalkPointerEnd}
                  @lostpointercapture=${this.handleTalkPointerEnd}
                  @keydown=${this.handleTalkKeyDown}
                  @keyup=${this.handleTalkKeyUp}
                  @blur=${this.handleTalkButtonBlur}
                >
                  ${this.icon(this.talkbackTalking ? mdiMicrophone : mdiMicrophoneOff)}
                  ${showActionButtonLabels ? html`<span>${localize(this.hass, "talkback.talk_short")}</span>` : nothing}
                </button>
              `
            : nothing}
          ${showDoor
            ? html`
                <button
                  class=${classMap({
                    "visitor-action": true,
                    "camera-control": true,
                    "door-action": true,
                    "contact-open": contactOpen,
                    "contact-unknown": contactUnknown,
                    holding: !contactOpen && this.doorActionStatus === "holding",
                    working: !contactOpen && this.doorActionStatus === "working",
                    success: !contactOpen && this.doorActionStatus === "success",
                    error: !contactOpen && this.doorActionStatus === "error",
                  })}
                  type="button"
                  aria-label=${doorAccessibleLabel}
                  title=${doorAccessibleLabel}
                  aria-busy=${String(this.doorActionStatus === "working")}
                  aria-describedby=${this.viewerFeedback?.source === "door"
                    ? "ring-view-door-feedback"
                    : nothing}
                  ?disabled=${doorDisabled}
                  @contextmenu=${(event: Event) => event.preventDefault()}
                  @click=${this.handleDoorClick}
                  @pointerdown=${this.handleDoorPointerDown}
                  @pointerup=${this.handleDoorPointerEnd}
                  @pointercancel=${this.handleDoorPointerEnd}
                  @lostpointercapture=${this.handleDoorPointerEnd}
                  @keydown=${this.handleDoorKeyDown}
                  @keyup=${this.handleDoorKeyUp}
                  @blur=${this.handleDoorBlur}
                >
                  ${this.icon(doorIcon)}
                  ${showActionButtonLabels
                    ? html`
                        <span class="door-action-copy">
                          <span>${door.visible}</span>
                          ${contactUnknown
                            ? html`<span class="door-contact-state"
                                >${contactUnknownLabel}</span
                              >`
                            : nothing}
                        </span>
                      `
                    : nothing}
                </button>
              `
            : nothing}
        </div>
      </div>
    `;
  }

  private shouldShowDoorControl(): boolean {
    return Boolean(
      this.showControls && !this.doorRestoreBlocked && this.config?.door_entity && !stillOnly(this.config)
      && (
        this.config.door_control_location === "dashboard_and_viewer"
        || this.config.door_control_location === (this.inline ? "dashboard_only" : "viewer_only")
      )
      && (
        !this.inline
        || this.config.door_control_visibility === "all_views"
        || ["pending", "retrying", "ready", "playback-blocked"].includes(
          this.mediaStatus,
        )
      )
      && (
        this.mode === "live"
        || this.config.door_control_visibility === "all_views"
      ),
    );
  }

  private shouldShowTalkControl(): boolean {
    return Boolean(
      this.showControls && this.mode === "live"
      && this.config?.two_way_audio
      && ["pending", "ready"].includes(this.mediaStatus)
      // When both possible providers have Talk, render it disabled from
      // the first frame so the door button never appears alone in the middle.
      && (this.activeTalkback === "ring_view" || this.activeTalkback === "home_assistant"
        || (this.activeTalkback === "detecting" && this.hass
          && hasRingTalkbackFallback(this.hass, this.config.live_entity, this.config.talkback_provider))),
    );
  }

  private doorEntity(): HassEntity | undefined {
    const entityId = this.config?.door_entity;
    return entityId ? this.hass?.states[entityId] : undefined;
  }

  private doorContactState(): DoorContactState | undefined {
    const entityId = this.config?.door_contact_entity;
    if (!entityId) return undefined;
    const state = this.hass?.states[entityId]?.state;
    if (state === "on" || state === "open") return "open";
    if (state === "off" || state === "closed") return "closed";
    return "unknown";
  }

  private doorPending(): boolean {
    const hass = this.hass;
    return !!(hass && this.config?.door_entity
      && pendingDoors.get(hass.connection ?? hass.callService ?? hass)?.has(this.config.door_entity));
  }

  private doorActionDisabled(): boolean {
    const entity = this.doorEntity();
    if (
      !this.config?.door_entity
      || this.doorRestoreBlocked
      || this.hass?.connection?.connected === false
      || this.doorContactState() === "open"
      || entityIsUnavailable(entity)
      || entity?.state === "jammed"
      || this.doorPending()
      || this.doorActionStatus === "working"
      || this.doorActionStatus === "success"
    ) {
      return true;
    }
    if (this.doorWaitingForLiveVideo()) {
      return true;
    }
    if (this.config.door_action === "open") {
      return !supportsLockOpen(entity) || ["open", "opening"].includes(entity?.state ?? "");
    }
    return ["unlocked", "unlocking", "open", "opening"].includes(entity?.state ?? "");
  }

  private doorActionLabelKey(): TranslationKey {
    const entity = this.doorEntity();
    if (this.doorContactState() === "open") {
      return "door.contact_open";
    }
    if (entityIsUnavailable(entity)) return "door.unavailable";
    if (entity?.state === "jammed") return "door.jammed";
    if (this.config?.door_action === "open" && !supportsLockOpen(entity)) {
      return "door.open_unsupported";
    }
    if (this.doorWaitingForLiveVideo()) {
      return this.config?.door_action === "open" ? "door.open_when_ready" : "door.unlock_when_ready";
    }
    if (
      this.doorPending() || this.doorActionStatus === "working"
      || (this.config?.door_action === "unlock" && entity?.state === "unlocking")
      || (this.config?.door_action === "open" && entity?.state === "opening")
    ) {
      return this.config?.door_action === "open" ? "door.opening" : "door.unlocking";
    }
    if (this.config?.door_action === "open" && entity?.state === "open") {
      return "door.opened";
    }
    if (
      this.config?.door_action === "unlock"
      && ["unlocked", "open"].includes(entity?.state ?? "")
    ) {
      return "door.unlocked";
    }
    if (this.doorActionStatus === "success") {
      return this.config?.door_action === "open" ? "door.open_sent" : "door.unlock_sent";
    }
    if (this.config?.door_hold_to_activate) {
      return this.config.door_action === "open" ? "door.hold_to_open" : "door.hold_to_unlock";
    }
    return this.config?.door_action === "open" ? "door.open" : "door.unlock";
  }

  private liveVideoReady(): boolean {
    return this.mode === "live" && this.mediaStatus === "ready"
      && !this.suspended && !this.liveDisconnected && !this.nativeRestarting;
  }

  private doorWaitingForLiveVideo(): boolean {
    return this.config?.door_control_visibility === "live_only" && !this.liveVideoReady();
  }

  // Cancel synchronously even if recovery arrives before Lit renders the loss.
  private setLiveDisconnected(lost: boolean): void {
    this.liveDisconnected = lost;
    if (lost && this.doorWaitingForLiveVideo()) this.cancelDoorHold();
  }

  private doorActionIcon(): string {
    const entity = this.doorEntity();
    const contactState = this.doorContactState();
    if (contactState === "open") return mdiDoorOpen;
    if (contactState === "closed") return mdiDoorClosed;
    if (contactState === "unknown") return mdiAlertCircleOutline;
    if (
      entityIsUnavailable(entity)
      || entity?.state === "jammed"
      || (this.config?.door_action === "open" && !supportsLockOpen(entity))
      || this.doorActionStatus === "error"
    ) {
      return mdiAlertCircleOutline;
    }
    if (this.doorActionStatus === "working") return mdiLoading;
    if (this.doorActionStatus === "success") return mdiCheckCircleOutline;
    return this.config?.door_action === "open"
      ? mdiDoorOpen
      : mdiLockOpenVariantOutline;
  }

  private handleTalkbackState = (
    event: CustomEvent<NativeTalkbackState>,
  ): void => {
    if (
      event.currentTarget
      !== this.talkbackPlayer()
    ) {
      return;
    }
    if (!event.detail.ready) {
      this.cancelTalkPress();
    }
    if (this.activeTalkback === "ring_view") {
      this.setLiveDisconnected(Boolean(event.detail.disconnected));
    }
    const insecure = window.isSecureContext === false;
    this.talkbackReason = insecure ? "talkback.https_required" : event.detail.reason;
    this.talkbackReady = !insecure && event.detail.ready;
    this.talkbackRequesting = event.detail.requesting;
    this.talkbackTalking = event.detail.talking;
  };

  private talkbackPlayer(): RingViewRingWebRtcPlayer | RingViewNativeCameraAdapter | null {
    if (this.activeTalkback === "home_assistant") {
      return this.shadowRoot?.querySelector("ring-view-native-camera-adapter") ?? null;
    }
    return this.shadowRoot?.querySelector("ring-view-ring-webrtc-player") ?? null;
  }

  private cancelTalkPress(): void {
    if (this.talkPointerId !== undefined || this.talkKey !== undefined) this.requestUpdate();
    this.talkPointerId = undefined;
    this.talkKey = undefined;
    this.talkbackPlayer()?.stopTalking();
  }

  private handleTalkPointerDown = (event: PointerEvent): void => {
    if (
      event.button !== 0
      || !event.isPrimary
      || this.talkPointerId !== undefined
      || this.talkKey !== undefined
      || !this.talkbackReady
    ) {
      return;
    }
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    this.talkPointerId = event.pointerId;
    this.requestUpdate();
    this.talkbackPlayer()?.startTalking();
  };

  private handleTalkPointerEnd = (event: PointerEvent): void => {
    if (this.talkPointerId !== event.pointerId) return;
    this.cancelTalkPress();
  };

  private handleTalkKeyDown = (event: KeyboardEvent): void => {
    if (
      ![" ", "Enter"].includes(event.key)
      || event.repeat
      || this.talkKey !== undefined
      || this.talkPointerId !== undefined
      || !this.talkbackReady
    ) {
      return;
    }
    event.preventDefault();
    this.talkKey = event.code || event.key;
    this.requestUpdate();
    this.talkbackPlayer()?.startTalking();
  };

  private handleTalkKeyUp = (event: KeyboardEvent): void => {
    if (this.talkKey !== (event.code || event.key)) return;
    event.preventDefault();
    this.cancelTalkPress();
  };

  private handleTalkButtonBlur = (): void => {
    if (this.talkKey !== undefined) this.cancelTalkPress();
  };

  private handleDoorPointerDown = (event: PointerEvent): void => {
    if (
      !this.config?.door_hold_to_activate
      || event.button !== 0
      || !event.isPrimary
      || this.doorPointerId !== undefined
      || this.doorActionDisabled()
    ) {
      return;
    }
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    this.doorPointerId = event.pointerId;
    this.beginDoorHold();
  };

  private handleDoorPointerEnd = (event: PointerEvent): void => {
    if (this.doorPointerId !== event.pointerId) return;
    this.doorPointerId = undefined;
    this.cancelDoorHold();
  };

  private handleDoorKeyDown = (event: KeyboardEvent): void => {
    if (
      !this.config?.door_hold_to_activate
      || ![" ", "Enter"].includes(event.key)
      || event.repeat
      || this.doorKeyboardPressed
      || this.doorActionDisabled()
    ) {
      return;
    }
    event.preventDefault();
    this.doorKeyboardPressed = true;
    this.beginDoorHold();
  };

  private handleDoorKeyUp = (event: KeyboardEvent): void => {
    if (![" ", "Enter"].includes(event.key) || !this.doorKeyboardPressed) return;
    event.preventDefault();
    this.doorKeyboardPressed = false;
    this.cancelDoorHold();
  };

  private handleDoorBlur = (): void => {
    if (this.doorKeyboardPressed) this.cancelDoorHold();
  };

  private handleDoorClick = (): void => {
    if (this.config?.door_hold_to_activate || this.doorActionDisabled()) return;
    void this.executeDoorAction();
  };

  private beginDoorHold(): void {
    if (this.doorHoldTimer !== undefined || this.doorActionDisabled()) return;
    this.clearDoorFeedback();
    this.doorActionStatus = "holding";
    this.doorHoldTimer = window.setTimeout(() => {
      this.doorHoldTimer = undefined;
      this.doorPointerId = undefined;
      this.doorKeyboardPressed = false;
      void this.executeDoorAction();
    }, DOOR_HOLD_DURATION_MS);
  }

  private cancelDoorHold(): void {
    if (this.doorHoldTimer !== undefined) {
      window.clearTimeout(this.doorHoldTimer);
      this.doorHoldTimer = undefined;
    }
    this.doorPointerId = undefined;
    this.doorKeyboardPressed = false;
    if (this.doorActionStatus === "holding") this.doorActionStatus = "idle";
  }

  private async executeDoorAction(): Promise<void> {
    const hass = this.hass;
    const entityId = this.config?.door_entity;
    const action = this.config?.door_action;
    if (
      !hass
      || !entityId
      || !action
      || this.doorActionDisabled()
      || document.hidden
    ) {
      this.cancelDoorHold();
      return;
    }

    this.cancelDoorHold();
    this.clearDoorFeedback();
    this.doorActionStatus = "working";
    const token = ++this.doorActionToken;
    const owner = hass.connection ?? hass.callService ?? hass;
    const pending = pendingDoors.get(owner) ?? new Set<string>();
    pendingDoors.set(owner, pending);
    pending.add(entityId);
    doorChanges.dispatchEvent(new Event("change"));
    let timeout: number | undefined;
    let timedOut = false;

    try {
      if (!hass.callService) throw new Error("Home Assistant service API unavailable");
      await Promise.race([
        hass.callService("lock", action, { entity_id: entityId }),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => {
            timedOut = true;
            reject(new Error("Door response timed out"));
          }, 30_000);
        }),
      ]);
      if (token !== this.doorActionToken || !this.open) return;
      const message = localize(
        this.hass,
        action === "open" ? "door.open_sent" : "door.unlock_sent",
      );
      this.doorActionStatus = "success";
      this.setViewerFeedback("door", message, "status");
      this.doorFeedbackTimer = window.setTimeout(() => {
        if (token !== this.doorActionToken) return;
        this.doorFeedbackTimer = undefined;
        this.clearViewerFeedback("door");
        this.doorActionStatus = "idle";
      }, DOOR_SUCCESS_DURATION_MS);
    } catch {
      if (token !== this.doorActionToken || !this.open) return;
      const message = localize(
        this.hass,
        timedOut ? "door.unconfirmed" : action === "open" ? "door.open_failed" : "door.unlock_failed",
      );
      this.doorActionStatus = "error";
      this.setViewerFeedback("door", message, "error");
      this.doorFeedbackTimer = window.setTimeout(() => {
        if (token !== this.doorActionToken) return;
        this.doorFeedbackTimer = undefined;
        this.clearViewerFeedback("door");
        this.doorActionStatus = "idle";
      }, DOOR_ERROR_DURATION_MS);
    } finally {
      window.clearTimeout(timeout);
      pending.delete(entityId);
      doorChanges.dispatchEvent(new Event("change"));
    }
  }

  private clearDoorFeedback(): void {
    if (this.doorFeedbackTimer !== undefined) {
      window.clearTimeout(this.doorFeedbackTimer);
      this.doorFeedbackTimer = undefined;
    }
    this.clearViewerFeedback("door");
    if (["success", "error"].includes(this.doorActionStatus)) {
      this.doorActionStatus = "idle";
    }
  }

  private resetVisitorActions(): void {
    this.cancelTalkPress();
    this.cancelDoorHold();
    this.clearDoorFeedback();
    this.doorActionToken += 1;
    this.doorActionStatus = "idle";
    this.talkbackReady = false;
    this.talkbackRequesting = false;
    this.talkbackTalking = false;
    this.talkbackReason = undefined;
    this.clearViewerFeedback("session");
    this.clearViewerFeedback("pip");
    window.clearTimeout(this.pipFeedbackTimer);
  }

  private get viewerFeedback(): ViewerFeedback | undefined {
    // Independent expiry lets a short-lived success clear without erasing
    // an unrelated failure, or a stale timer dismissing a newer message.
    const { door, session, pip, download, snapshot } = this.feedbackBySource;
    const notes = [door, session, pip, download, snapshot];
    return notes.find(note => note?.kind === "error") ?? notes.find(Boolean);
  }

  private setViewerFeedback(
    source: ViewerFeedbackSource,
    message: string,
    kind: ViewerFeedback["kind"],
  ): void {
    this.feedbackBySource = { ...this.feedbackBySource, [source]: { source, message, kind } };
  }

  private clearViewerFeedback(source: ViewerFeedbackSource): void {
    if (this.feedbackBySource[source]) this.feedbackBySource = { ...this.feedbackBySource, [source]: undefined };
  }

  private renderMedia(
    pill: TemplateResult | typeof nothing,
    feedback: TemplateResult | typeof nothing,
  ): TemplateResult {
    const entity = this.activeEntity();
    const entityId = this.activeEntityId();
    if (stillOnly(this.config!)) {
      return html`<div class="media-frame" role="group">
        ${entityIsUnavailable(entity)
          ? html`<div class="state-layer" role="status">${localize(this.hass, "viewer.entity_unavailable")}</div>`
          : html`<img class="poster" src=${posterUrl(this.hass!, entity, entityId)} alt=${this.dialogTitle()}>`}
      </div>`;
    }
    const session = this.session;
    const unavailable = entityIsUnavailable(entity);
    const canRender =
      !unavailable &&
      !this.suspended &&
      (this.mode === "live" || this.recordingStarted);
    const ratio = aspectRatioNumber(this.config!.aspect_ratio);
    const posterEntityId = this.activePosterEntityId();
    const posterRevision = posterEntityId === this.config!.recording_entity
      ? recordingPosterRevision(this.hass!.states[posterEntityId])
      : posterEntityId === this.config!.snapshot_entity
        ? String(this.hass!.states[posterEntityId]?.attributes.timestamp ?? "")
        : this.mode === "last_recording" ? recordingPosterRevision(entity) : undefined;
    const poster = posterUrl(
      this.hass!,
      this.hass!.states[posterEntityId],
      posterEntityId,
      posterRevision,
    );
    const clip = this.mode === "last_recording" ? recordingEventMarker(entity) : undefined;
    const clipKey = `${entityId}:${session}:${clip ?? ""}`;
    let fallbackUrl = this.mode === "last_recording" ? recordingUrl(entity) : undefined;
    // Keep an already playing or paused clip mounted through URL renewal.
    const mounted = this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback");
    if (clip && this.activeClip?.key === clipKey && mounted && this.recordingPlayback.has(mounted)) {
      fallbackUrl = this.activeClip.url;
    } else if (fallbackUrl && !this.waitingForClipUrl && !this.recordingPreparationActive && canRender) {
      this.activeClip = { key: clipKey, url: fallbackUrl, event: clip };
    }
    const recordingSelect = this.mode === "last_recording"
      && entityId.startsWith("select.");
    const renderActiveMedia =
      canRender && !this.waitingForClipUrl && ["pending", "ready", "playback-blocked"].includes(this.mediaStatus);
    const useRecordingVideo = Boolean(
      renderActiveMedia
      && fallbackUrl
      && !this.recordingVideoFailed
      && !this.recordingPreparationActive,
    );
    const useNativeMedia = renderActiveMedia
      && !useRecordingVideo
      && !recordingSelect
      && this.activeTalkback !== "detecting";
    const useTalkbackPlayer = Boolean(
      canRender
      && this.mode === "live"
      && this.activeTalkback === "ring_view",
    );
    // With no toolbar a second tap still gives access to fullscreen.
    const expandOnTap = this.inline && (this.config!.dashboard_tap_action === "fullscreen"
      || (!this.showControls && this.inlineStarted));
    const waitingForInitialStart = Boolean(
      (this.inline && !this.inlineStarted)
      || (this.mode === "last_recording" && !this.recordingStarted),
    );

    return html`
      <div
        class="media-frame"
        role=${this.showControls && bothModes(this.config!) ? "tabpanel" : "group"}
        @ring-view-media-aspect-ratio=${(event: CustomEvent<MediaAspectRatioDetail>) =>
          this.handlePlayerAspectRatio(event, session)}
        aria-labelledby=${!this.showControls || !bothModes(this.config!) ? nothing :
          this.mode === "live" ? "ring-view-tab-live" : "ring-view-tab-recording"
        }
      >
        <img
          class="poster"
          style=${styleMap({ visibility: !this.minimized && this.loadedPoster === poster ? "visible" : "hidden" })}
          data-entity-id=${posterEntityId}
          src=${poster || nothing}
          alt=""
          aria-hidden="true"
          @load=${this.handlePosterLoad}
          @error=${this.handlePosterError}
        />
        ${expandOnTap
          ? html`<button type="button" class="initial-start-surface expand-surface"
              ?data-transport=${this.showControls && renderActiveMedia}
              aria-label=${localize(this.hass, "viewer.expand_aria")}
              @click=${this.expand}></button>`
          : waitingForInitialStart
          ? html`
              <button
                class="initial-start-surface"
                type="button"
                aria-label=${localize(
                  this.hass,
                  this.mode === "live"
                    ? "viewer.start_live"
                    : "viewer.play_recording",
                )}
                title=${localize(
                  this.hass,
                  this.mode === "live"
                    ? "viewer.start_live"
                    : "viewer.play_recording",
                )}
                @click=${this.mode === "live"
                  ? this.startInlineLive
                  : this.startRecording}
              ></button>
            `
          : nothing}
        ${useNativeMedia
          ? keyed(
              `${entityId}:${this.session}`,
              html`
                ${useTalkbackPlayer
                  ? html`
                      <ring-view-ring-webrtc-player
                        class=${this.mediaStatus === "pending" ? "pending" : ""}
                        .hass=${this.hass}
                        .entityId=${entityId}
                        .muted=${this.liveMuted}
                        .fitMode=${this.config!.fit_mode}
                        .poster=${poster}
                        .externalControls=${true}
                        @ring-webrtc-ready=${this.handleMediaReady}
                        @ring-webrtc-error=${this.handleRingWebRtcError}
                        @ring-webrtc-resume=${this.handleLiveResumeRequired}
                        @ring-webrtc-playback-blocked=${this.handlePlaybackBlocked}
                        @ring-webrtc-capabilities=${this.handleMediaCapabilities}
                        @ring-talkback-state=${this.handleTalkbackState}
                        @ring-webrtc-status=${this.handleRingWebRtcStatus}
                      ></ring-view-ring-webrtc-player>
                    `
                  : html`
                      <ring-view-native-camera-adapter
                        class=${this.mediaStatus === "pending" ? "pending" : ""}
                        .stateObj=${entity}
                        .connection=${this.hass?.connection}
                        @native-live-resume=${this.handleLiveResumeRequired}
                        .expandedLive=${!this.inline && this.mode === "live" && this.config!.show_pip_button}
                        .pinStatusBadge=${this.nativeViewer && (this.visitorHovered || this.visitorPinned)}
                        @native-viewer=${this.handleNativeViewer}
                        @native-badge-layout=${this.handleBadgeLayout}
                        @native-controls-hidden=${this.handleNativeControls}
                        .persistentLive=${this.inline && this.mode === "live" && this.activeTalkback === "home_assistant"}
                        .nativeTalkback=${this.activeTalkback === "home_assistant"}
                        @ring-talkback-state=${this.handleTalkbackState}
                        .controls=${this.showControls}
                        .muted=${this.mode === "live" ? this.liveMuted : this.recordingMuted}
                        .allowExoPlayer=${true}
                        .aspectRatio=${ratio}
                        .fitMode=${this.config!.fit_mode}
                        .passiveSurface=${this.mode === "live"}
                        @native-connection-lost=${this.handleNativeConnection}
                        @native-video-restarting=${this.handleNativeRestart}
                        @native-video-changed=${this.syncPictureSource}
                        @native-media-ready=${this.handleMediaReady}
                        @native-media-error=${this.handleMediaError}
                        @native-media-capabilities=${this.handleMediaCapabilities}
                      ></ring-view-native-camera-adapter>
                    `}
              `,
            )
          : nothing}
        ${useRecordingVideo
          ? keyed(
              `${clipKey}:recording-video`,
              html`
              <video
                .defaultMuted=${this.recordingMuted}
                .muted=${this.recordingMuted}
                .defaultPlaybackRate=${1}
                .playbackRate=${1}
                .src=${fallbackUrl}
                class=${classMap({
                  "video-fallback": true,
                  pending: this.mediaStatus === "pending",
                })}
                poster=${poster}
                playsinline
                autoplay
                preload="auto"
                .controls=${this.showControls}
                tabindex=${this.showControls ? "0" : "-1"}
                @canplay=${this.handleRecordingCanPlay}
                @loadedmetadata=${(event: Event) => this.handleRecordingDimensions(event, session)}
                @resize=${(event: Event) => this.handleRecordingDimensions(event, session)}
                @error=${this.handleRecordingVideoError}
                @play=${this.handleRecordingPlay}
                @ratechange=${this.handleRecordingRateChange}
                @volumechange=${this.handleRecordingVolumeChange}
                @pause=${this.handleRecordingPause}
                @ended=${this.handleRecordingEnded}
              ></video>
            `,
            )
          : nothing}
        ${this.renderStateLayer(unavailable, useRecordingVideo)}
        ${!this.inline && (pill !== nothing || feedback !== nothing)
          ? html`<div class="video-status"
              ?data-native=${this.nativeViewer && this.mediaStatus === "ready"}>
              ${pill}${feedback}
            </div>`
          : nothing}
        ${this.inline ? nothing : this.renderVisitorActions()}
      </div>
    `;
  }

  private renderStateLayer(
    unavailable: boolean,
    hasRecordingFallback: boolean,
  ): TemplateResult | typeof nothing {
    const ringNeedsLiveAction = this.config?.live_entity && this.ringing
      && (this.mode !== "live" || (this.inline && !this.inlineStarted));
    if (ringNeedsLiveAction) {
      const hasVisitorControls =
        this.shouldShowDoorControl() || this.shouldShowTalkControl();
      return openLivePrompt(this.hass, hasVisitorControls, () => this.selectMode("live"));
    }

    if (this.mediaStatus === "playback-blocked" && hasRecordingFallback && !this.showControls) {
      return html`<div class="state-layer blocking-state"><button class="action-button primary"
        type="button" @click=${() => {
          const video = this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback");
          if (video) void this.playRecording(video, this.session);
        }}>${localize(this.hass, "viewer.play_recording")}</button></div>`;
    }
    if (this.waitingForCamera) return nothing;
    if (unavailable) {
      return html`
        <div class="state-layer blocking-state unavailable-state" role="status">
          <div class="state-card">
            ${this.inline
              ? html`<div class="state-title" data-status="unavailable">${localize(this.hass, "viewer.badge_unavailable")}</div>`
              : nothing}
            <div class="state-actions">
              <button class="action-button primary" type="button" @click=${this.retry}>
                ${localize(this.hass, "common.retry")}
              </button>
              ${this.inline ? nothing : this.renderAlternateModeButton()}
            </div>
          </div>
        </div>
      `;
    }

    if (this.suspended) {
      return html`
        <div class="state-layer blocking-state suspended-state" role="status">
          <div class="state-card">
            <div class="state-title">
              ${localize(this.hass, "viewer.suspended")}
            </div>
          </div>
        </div>
      `;
    }

    if (this.inline && !this.inlineStarted) return nothing;

    if (this.mode === "live" && this.mediaStatus === "awaiting-resume") {
      return html`
        <div class="state-layer play-layer resume-state">
          <button class="action-button primary play-recording resume-live" type="button"
            @click=${this.resumeLive}>
            ${this.icon(mdiPlay)}
            <span>${localize(this.hass, "viewer.resume_live")}</span>
          </button>
        </div>
      `;
    }

    if (this.mediaStatus === "compatibility" && !hasRecordingFallback) {
      return html`
        <div class="state-layer blocking-state compatibility-state" role="alert">
          <div class="state-card">
            <div class="state-title">
              ${localize(this.hass, "viewer.native_unavailable_title")}
            </div>
            <div class="state-detail">
              ${localize(this.hass, "viewer.native_unavailable_detail")}
            </div>
            <div class="state-actions">
              <button class="action-button primary" type="button" @click=${this.openMoreInfo}>
                ${localize(this.hass, "viewer.open_ha_camera")}
              </button>
              ${this.inline ? nothing : this.renderAlternateModeButton()}
            </div>
          </div>
        </div>
      `;
    }

    if (this.mediaStatus === "error") {
      const recordingDetail = this.recordingFailureDetail
        ?? (this.hass?.entities?.[this.config!.recording_entity]?.platform === "ring"
          ? localize(this.hass, "viewer.ring_protect") : undefined);
      const errorTitle = this.mode === "live"
        ? localize(this.hass, "viewer.live_failed")
        : localize(
            this.hass,
            this.inline
              ? "viewer.recording_unavailable_short"
              : "viewer.recording_unavailable",
          );
      return html`
        <div class="state-layer blocking-state error-state" role="alert">
          <div class="state-card">
            <div class="state-title" data-status=${this.inline ? "disconnected" : nothing}>
              ${this.inline && this.mode === "live" ? localize(this.hass, "viewer.badge_disconnected") : errorTitle}
            </div>
            ${this.mode === "last_recording" && recordingDetail
              ? html`<div class="state-detail">
                  ${recordingDetail}
                </div>`
              : nothing}
            <div class="state-actions">
              <button class="action-button primary" type="button" @click=${this.retry}>
                ${localize(this.hass, "common.retry")}
              </button>
              ${this.inline ? nothing : this.renderAlternateModeButton()}
            </div>
          </div>
        </div>
      `;
    }

    return nothing;
  }

  private renderAlternateModeButton(): TemplateResult | typeof nothing {
    if (!bothModes(this.config!)) return nothing;
    const alternate = this.mode === "live" ? "last_recording" : "live";
    return html`
      <button class="action-button" type="button" @click=${() => this.selectMode(alternate)}>
        ${localize(
          this.hass,
          alternate === "live" ? "viewer.switch_live" : "viewer.switch_recording",
        )}
      </button>
    `;
  }

  private selectMode(mode: CameraMode): void {
    if (!this.config || !(mode === "live" ? this.config.live_entity : this.config.recording_entity)) return;
    this.dismissMenu(false);
    if (mode === this.mode) {
      if (this.inline && !this.inlineStarted) {
        this.inlineStarted = true;
        this.recordingStarted = true;
        this.resetMediaAttempt();
        this.startMedia();
      }
      return;
    }
    this.resetVisitorActions();
    this.resetSnapshotAction();
    this.clearAutomaticLiveRecovery();
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.automaticLiveRetry = true;
    // Keep the expanded frame fixed through the rest of this opening.
    // A different video shape fits inside it using the configured fit mode.
    this.resetAutoAspectRatio(this.autoAspectRatio ?? (this.inline ? undefined : 16 / 9));
    this.mode = mode;
    saveMode(this.config, mode);
    this.liveMuted = this.inline
      ? this.config.dashboard_live_muted
      : this.config.live_muted;
    this.inlineStarted = true;
    this.recordingStarted = this.inline
      ? true
      : mode === "live" || this.config.fullscreen_autoplay_recording;
    this.resetMediaAttempt();
    this.statusAnnouncement = localize(
      this.hass,
      mode === "live"
        ? "viewer.mode_selected_live"
        : "viewer.mode_selected_recording",
    );
    this.syncUrl();
    this.startMedia();
  }

  private startMedia(): void {
    this.waitingForClipUrl = false;
    this.activeClip = undefined;
    if (this.config && stillOnly(this.config)) {
      this.mediaStatus = "idle";
      return;
    }
    this.nativeViewer = false;
    this.visitorHovered = false;
    this.clearBadgeLayout();
    this.nativeControlsHidden = false;
    this.nativeRestarting = false;
    this.liveDisconnected = false;
    if (!this.open || this.suspended) {
      this.mediaStatus = "idle";
      return;
    }
    if (this.mode === "last_recording" && !this.recordingStarted) {
      this.mediaStatus = "idle";
      return;
    }
    if (this.inline && !this.inlineStarted) {
      this.mediaStatus = "idle";
      return;
    }
    if (entityIsUnavailable(this.activeEntity())) {
      if (!this.inline && this.mode === "live" && this.backendStarting()) {
        this.waitForCamera();
        this.tryAutomaticLiveResume();
        return;
      }
      this.mediaStatus = "error";
      this.statusAnnouncement = localize(this.hass, "viewer.entity_unavailable");
      return;
    }
    const ringMqttRecording = this.mode === "last_recording"
      && this.hass
      && isRingMqttEventSelect(this.hass, this.activeEntityId());
    if (ringMqttRecording && this.prepareNewestRingMqttRecording()) return;
    if (this.mode === "last_recording" && this.supersededClipUrl) {
      if (recordingUrl(this.activeEntity()) === this.supersededClipUrl) {
        this.waitForClipUrl();
        return;
      }
      if (recordingUrlIsReady(this.activeEntity())) this.supersededClipUrl = undefined;
    }
    if (
      this.mode === "last_recording"
      && ringMqttRecording
      && (
        !recordingUrlIsReady(this.activeEntity())
        || this.recordingVideoFailed
      )
    ) {
      if (this.recordingRefreshAttempted) {
        this.failRecordingPreparation("viewer.recording_playback_failed");
        return;
      }
      this.recordingRefreshAttempted = true;
      void this.refreshRingMqttRecording();
      return;
    }
    if (
      this.mode === "last_recording"
      && this.activeEntityId().startsWith("select.")
      && !recordingUrlIsReady(this.activeEntity())
    ) {
      this.failRecordingPreparation("viewer.recording_source_unsupported");
      return;
    }
    if (this.inline && this.mode === "live" && !this.claimInlineLive()) {
      this.waitForLiveResume();
      return;
    }
    this.recordingPreparationActive = false;
    this.recordingFailureDetail = undefined;
    this.mediaStatus = "pending";
    this.session = this.lifecycle.next();
    this.talkbackReason = undefined;
    this.talkbackReady = false;
    this.talkbackTalking = false;
    this.talkbackRequesting = false;
    if (this.showControls && this.mode === "live" && this.config?.two_way_audio && this.hass) {
      this.activeTalkback = "detecting";
      void this.selectTalkback(this.session, this.config, this.hass);
    } else {
      this.activeTalkback = "none";
    }
    this.lifecycle.scheduleTimeout(
      () => this.failMedia(),
      LIVE_TIMEOUT_SECONDS * 1_000,
    );
  }

  private async selectTalkback(session: number, config: NormalizedConfig, hass: HomeAssistant): Promise<void> {
    const provider = await resolveTalkbackProvider(hass, config.live_entity, config.talkback_provider);
    if (!this.open || this.lifecycle.current() !== session || this.config !== config
      || this.mode !== "live" || this.suspended) return;
    this.activeTalkback = provider;
    if (provider === "none" && config.talkback_provider !== "auto") {
      const key = config.talkback_provider === "home_assistant"
        ? "talkback.native_unavailable" : "warning.talkback_unsupported";
      this.setViewerFeedback("session", localize(this.hass, key), "status");
    }
  }

  private resetMediaAttempt(): void {
    this.cancelRecordingPreparation(true);
    this.newestRecordingMarker = undefined;
    this.cancelTalkPress();
    this.retryCount = 0;
    this.liveDisconnected = false;
    // Audio policy is explicit and context-specific. A browser may still
    // require a user gesture for audible autoplay, but Ring View must not
    // silently replace the configured preference with its own mute decision.
    this.recordingMuted = this.mode === "last_recording"
      && Boolean(this.config)
      && (this.inline
        ? this.config!.dashboard_recording_muted
        : this.config!.recording_muted);
    this.liveHasAudio = undefined;
    this.recordingVideoFailed = false;
    this.recordingPlaybackRetriedSource = undefined;
    this.talkbackReady = false;
    this.talkbackRequesting = false;
    this.talkbackTalking = false;
  }

  // An Event Select may publish the new ID while it still advertises the
  // previous video. Never let canplay pin that URL under the new ID.
  private observeClipTransition(): void {
    const current = this.activeClip;
    if (this.mode !== "last_recording" || this.recordingPreparationActive || this.suspended
      || (!this.waitingForClipUrl && !current?.event) || !this.hass || !this.acceptsMediaEvent()) return;
    const entity = this.activeEntity();
    const id = this.activeEntityId();
    if (entityIsUnavailable(entity) || !(isRingMqttEventSelect(this.hass, id)
      || this.hass.entities?.[id]?.platform === "ring")) return;
    const event = recordingEventMarker(entity);
    if (!this.waitingForClipUrl && (!event || event === current?.event)) return;
    if (event && recordingUrlIsReady(entity) && recordingUrl(entity) !== (this.supersededClipUrl ?? current?.url)) {
      this.supersededClipUrl = undefined;
      this.startMedia();
      return;
    }
    if (this.waitingForClipUrl) return;
    this.supersededClipUrl = current?.url;
    this.waitForClipUrl();
  }

  private waitForClipUrl(): void {
    this.waitingForClipUrl = true;
    this.mediaStatus = "pending";
    this.statusAnnouncement = localize(this.hass, "viewer.loading_recording");
    this.lifecycle.scheduleTimeout(() => {
      this.waitingForClipUrl = false;
      this.failRecordingPreparation("viewer.recording_refresh_timeout");
    }, RECORDING_REFRESH_TIMEOUT_MS);
  }

  private prepareNewestRingMqttRecording(): boolean {
    if (
      !this.open
      || this.suspended
      || !this.hass
      || !this.config
      || this.mode !== "last_recording"
      || !this.recordingStarted
      || (this.inline && !this.inlineStarted)
      || this.config.recording_selection !== "newest"
      || !isRingMqttEventSelect(this.hass, this.activeEntityId())
      || this.recordingPreparationActive
    ) {
      return false;
    }

    const entity = this.activeEntity();
    const selection = newestRingMqttRecordingSelection(
      this.hass,
      this.config.last_activity_entity,
      entity,
    );
    // A transcoded fallback represents the same activity. Do not fight
    // other viewers by reselecting a shared selector on every HA update.
    if (!selection || this.newestRecordingMarker === selection.marker) return false;
    const advanced = this.newestRecordingMarker !== undefined;
    this.newestRecordingMarker = selection.marker;
    this.recordingRefreshAttempted = false;
    this.recordingTranscodeFallbackAttempted = false;
    this.recordingPlaybackRetriedSource = undefined;
    this.recordingVideoFailed = false;
    void this.refreshRingMqttRecording(selection.option, {
      allowUnchangedReady:
        !advanced && selection.recordingReady && entity?.state.trim() === selection.option,
      requireNewEvent: advanced || entity?.state.trim() !== selection.option || !selection.recordingReady,
      statusKey: "viewer.preparing_latest_recording",
    });
    return true;
  }

  private handlePosterLoad = (event: Event): void => {
    if (
      !(event.currentTarget instanceof HTMLImageElement)
      || event.currentTarget !== this.renderRoot.querySelector(".media-frame > .poster")
      || event.currentTarget.dataset.entityId !== this.activePosterEntityId()
    ) {
      return;
    }
    this.loadedPoster = event.currentTarget.getAttribute("src") ?? undefined;
    this.applyAutoAspectRatio(aspectRatioFromMedia(event.currentTarget), "poster");
  };

  private handlePosterError = (event: Event): void => {
    if (event.currentTarget !== this.renderRoot.querySelector(".media-frame > .poster")) return;
    this.loadedPoster = undefined;
  };

  private handleRecordingDimensions(event: Event, session: number): void {
    if (
      !(event.currentTarget instanceof HTMLVideoElement)
      || session !== this.lifecycle.current()
      || this.mode !== "last_recording"
      || event.currentTarget !== this.renderRoot.querySelector(".video-fallback")
    ) {
      return;
    }
    this.applyAutoAspectRatio(aspectRatioFromMedia(event.currentTarget), "media");
  }

  private handlePlayerAspectRatio(
    event: CustomEvent<MediaAspectRatioDetail>,
    session: number,
  ): void {
    event.stopPropagation();
    if (session !== this.lifecycle.current()) return;
    const target = event.composedPath()[0];
    const currentPlayer = this.renderRoot.querySelector(
      "ring-view-native-camera-adapter, ring-view-ring-webrtc-player",
    );
    if (!(target instanceof HTMLElement) || target !== currentPlayer) return;
    if (
      target.localName === "ring-view-native-camera-adapter"
      && (target as HTMLElement & { stateObj?: HassEntity }).stateObj?.entity_id
        !== this.activeEntityId()
    ) {
      return;
    }
    if (
      target.localName === "ring-view-ring-webrtc-player"
      && (target as HTMLElement & { entityId?: string }).entityId
        !== this.activeEntityId()
    ) {
      return;
    }
    const source = this.inline && event.detail.mediaKind === "image" ? "poster" : "media";
    this.applyAutoAspectRatio(event.detail.aspectRatio, source);
  }

  private applyAutoAspectRatio(
    aspectRatio: number | undefined,
    source: "poster" | "media",
  ): void {
    if (
      this.config?.aspect_ratio !== "auto"
      || aspectRatio === undefined
      || (!this.inline && this.autoAspectRatioSource === "held")
      || (source === "poster" && this.autoAspectRatioSource !== undefined
        && this.autoAspectRatioSource !== "poster")
    ) {
      return;
    }
    this.autoAspectRatioSource = source;
    if (aspectRatiosMatch(this.autoAspectRatio, aspectRatio)) return;
    this.autoAspectRatio = aspectRatio;
    if (this.inline) this.dispatchEvent(mediaAspectRatioEvent(aspectRatio));
  }

  private resetAutoAspectRatio(heldRatio?: number): void {
    this.autoAspectRatio = heldRatio;
    this.autoAspectRatioSource = heldRatio === undefined ? undefined : "held";
  }

  private async refreshRingMqttRecording(
    requestedOption?: string,
    options: {
      allowUnchangedReady?: boolean;
      requireNewEvent?: boolean;
      statusKey?: TranslationKey;
    } = {},
  ): Promise<void> {
    const hass = this.hass;
    const entityId = this.activeEntityId();
    const entity = this.activeEntity();
    const option = requestedOption ?? entity?.state.trim();
    if (
      !hass
      || !this.config
      || !option
      || option === "unknown"
      || option === "unavailable"
    ) {
      this.failRecordingPreparation("viewer.recording_selection_missing");
      return;
    }
    if (hass.connection?.connected === false || !hass.callService) {
      this.failRecordingPreparation("viewer.recording_refresh_failed");
      return;
    }

    this.finishPendingRecordingUpdate("cancelled");
    const token = ++this.recordingRefreshToken;
    const baseline = recordingSourceMarker(entity);
    const allowUnchangedReady = options.allowUnchangedReady
      ?? (this.recordingVideoFailed && recordingUrlIsReady(entity));
    this.waitingForClipUrl = false;
    this.recordingPreparationActive = true;
    this.recordingVideoFailed = false;
    this.recordingFailureDetail = undefined;
    this.lifecycle.dispose();
    this.session = this.lifecycle.current();
    this.mediaStatus = "pending";
    this.statusAnnouncement = localize(
      this.hass,
      options.statusKey
        ?? (requestedOption && requestedOption !== entity?.state.trim()
          ? "viewer.preparing_compatible_recording"
          : "viewer.refreshing_recording"),
    );
    const update = this.waitForRecordingUpdate(
      entityId, option, !!options.requireNewEvent, baseline,
    );

    void Promise.resolve()
      .then(() => hass.callService!(
        "select",
        "select_option",
        { option },
        { entity_id: entityId },
      ))
      .then(() => {
        if (!allowUnchangedReady || token !== this.recordingRefreshToken) return;
        const pending = this.pendingRecordingUpdate;
        if (!pending || pending.entityId !== entityId) return;
        pending.settleTimer = window.setTimeout(() => {
          const current = this.hass?.states[entityId];
          if (
            token === this.recordingRefreshToken
            && current?.state.trim() === option
            && recordingUrlIsReady(current)
            && recordingSourceMarker(current) === baseline
          ) {
            this.finishPendingRecordingUpdate("unchanged");
          }
        }, RECORDING_UNCHANGED_SETTLE_MS);
      })
      .catch(() => {
        if (token === this.recordingRefreshToken && this.open) {
          this.finishPendingRecordingUpdate("failed");
        }
      });

    const result = await update;
    if (
      token !== this.recordingRefreshToken
      || !this.open
      || this.mode !== "last_recording"
      || this.activeEntityId() !== entityId
    ) {
      return;
    }
    this.recordingPreparationActive = false;
    if (result === "cancelled") return;
    if (result === "failed") {
      this.failRecordingPreparation("viewer.recording_refresh_failed");
      return;
    }
    if (result === "timeout") {
      this.failRecordingPreparation("viewer.recording_refresh_timeout");
      return;
    }
    this.recordingVideoFailed = false;
    this.startMedia();
  }

  private waitForRecordingUpdate(
    entityId: string,
    option: string,
    requireNewEvent: boolean,
    baseline?: string,
  ): Promise<RecordingUpdateResult> {
    this.finishPendingRecordingUpdate("cancelled");
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.finishPendingRecordingUpdate("timeout");
      }, RECORDING_REFRESH_TIMEOUT_MS);
      const entity = this.activeEntity();
      this.pendingRecordingUpdate = {
        entityId, baseline, option, requireNewEvent, timer, resolve,
        url: recordingUrl(entity), event: recordingEventMarker(entity),
      };
    });
  }

  private observePendingRecordingUpdate(): void {
    const pending = this.pendingRecordingUpdate;
    if (!pending || !this.hass) return;
    const entity = this.hass.states[pending.entityId];
    const marker = recordingSourceMarker(entity);
    if (
      entity?.state.trim() === pending.option
      && marker !== undefined
      && marker !== pending.baseline
      && recordingUrl(entity) !== pending.url
      && (!pending.event || !pending.requireNewEvent
        || (!!recordingEventMarker(entity) && recordingEventMarker(entity) !== pending.event))
      && recordingUrlIsReady(entity)
    ) {
      this.finishPendingRecordingUpdate("updated");
    }
  }

  private finishPendingRecordingUpdate(result: RecordingUpdateResult): void {
    const pending = this.pendingRecordingUpdate;
    if (!pending) return;
    this.pendingRecordingUpdate = undefined;
    window.clearTimeout(pending.timer);
    if (pending.settleTimer !== undefined) {
      window.clearTimeout(pending.settleTimer);
    }
    pending.resolve(result);
  }

  private cancelRecordingPreparation(resetAttempt = false): void {
    this.waitingForClipUrl = false;
    this.recordingRefreshToken += 1;
    this.finishPendingRecordingUpdate("cancelled");
    this.recordingPreparationActive = false;
    if (!resetAttempt) return;
    this.recordingRefreshAttempted = false;
    this.recordingTranscodeFallbackAttempted = false;
    this.recordingVideoFailed = false;
    this.recordingFailureDetail = undefined;
  }

  private failRecordingPreparation(detailKey: TranslationKey): void {
    this.finishPendingRecordingUpdate("cancelled");
    this.recordingPreparationActive = false;
    this.lifecycle.dispose();
    this.session = this.lifecycle.current();
    this.mediaStatus = "error";
    this.recordingFailureDetail = localize(this.hass, detailKey);
    this.statusAnnouncement = this.recordingFailureDetail;
  }

  private acceptsMediaEvent(event?: Event): boolean {
    return this.open
      && ["pending", "ready", "playback-blocked"].includes(this.mediaStatus)
      && (!event || (event.currentTarget instanceof HTMLElement && event.currentTarget.isConnected));
  }

  private clearBadgeLayout(): void {
    const frame = this.renderRoot?.querySelector<HTMLElement>(".media-frame");
    for (const key of ["end", "center", "room", "next-row"]) frame?.style.removeProperty("--badge-" + key);
  }

  private handleBadgeLayout = (event: CustomEvent<null | {
    end: number; room: number; center: number; next: number;
  }>): void => {
    const adapter = this.renderRoot.querySelector("ring-view-native-camera-adapter");
    if (this.inline || !adapter || event.currentTarget !== adapter || !this.acceptsMediaEvent(event)) return;
    if (!event.detail) return this.clearBadgeLayout();
    const frame = adapter.parentElement!;
    const { end, room, center, next } = event.detail;
    // Keep the overview and reset button clear on zoomed phones.
    const wrap = room < 114;
    frame.style.setProperty("--badge-end", wrap ? "8px" : end + "px");
    frame.style.setProperty("--badge-center", (wrap ? next + 14 : center) + "px");
    frame.style.setProperty("--badge-room", wrap ? "calc(100% - 16px)" : room + "px");
    frame.style.setProperty("--badge-next-row", next + "px");
  };

  private handleNativeControls = (event: CustomEvent<boolean>): void => {
    if (this.nativeViewer && this.acceptsMediaEvent(event)
      && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.nativeControlsHidden = event.detail;
    }
  };

  private handleNativeViewer = (event: CustomEvent<boolean>): void => {
    if (!this.inline && this.mode === "live" && this.acceptsMediaEvent(event)
      && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.nativeViewer = event.detail;
      this.nativeControlsHidden = false;
    }
  };

  private handleNativeConnection = (event: CustomEvent<boolean>): void => {
    if (this.mode === "live" && this.acceptsMediaEvent(event)
      && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.setLiveDisconnected(event.detail);
    }
  };

  private handleNativeRestart = (event: CustomEvent<boolean>): void => {
    if (this.mode === "live" && this.mediaStatus === "ready" && this.acceptsMediaEvent(event)
      && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.nativeRestarting = event.detail;
      if (event.detail && this.doorWaitingForLiveVideo()) this.cancelDoorHold();
    }
  };

  private handleMediaReady = (event?: Event): void => {
    if (!this.acceptsMediaEvent(event)) return;
    this.clearAutomaticLiveRecovery();
    this.lifecycle.clearTimeout();
    this.mediaStatus = "ready";
    this.syncPictureSource();
    this.statusAnnouncement =
      this.mode === "live"
        ? this.liveAudioStatus()
        : this.recordingMuted
          ? localize(this.hass, "viewer.recording_loaded_muted")
          : localize(this.hass, "viewer.recording_loaded_audio");
  };

  private handleMediaCapabilities = (
    event: CustomEvent<NativeMediaCapabilities>,
  ): void => {
    if (this.mode !== "live" || typeof event.detail?.hasAudio !== "boolean") return;
    // Home Assistant's WebRTC player intentionally drops an arriving audio
    // track when it starts muted. In that state, hasAudio=false means "audio
    // was not attached", not necessarily "the camera has no audio".
    if (this.liveMuted && event.detail.hasAudio === false) return;
    // Multiple native candidates can report capabilities. A positive audio
    // result wins because Home Assistant can select that candidate when sound
    // is requested.
    this.liveHasAudio = this.liveHasAudio === true || event.detail.hasAudio;
    if (this.mediaStatus === "ready" && this.liveHasAudio) {
      this.statusAnnouncement = localize(this.hass, "viewer.live_connected_audio");
    } else if (this.mediaStatus === "ready" && this.liveHasAudio === false) {
      this.statusAnnouncement = localize(this.hass, "viewer.live_connected_no_audio");
    }
  };

  private liveAudioStatus(): string {
    if (this.liveMuted) return localize(this.hass, "viewer.live_connected_muted");
    if (this.liveHasAudio === true) {
      return localize(this.hass, "viewer.live_connected_audio");
    }
    if (this.liveHasAudio === false) {
      return localize(this.hass, "viewer.live_connected_no_audio");
    }
    return localize(this.hass, "viewer.live_detecting_audio");
  }

  private handleRecordingVideoError = (event?: Event): void => {
    if (this.mode !== "last_recording" || !this.acceptsMediaEvent(event)) return;
    const mqtt = this.hass && isRingMqttEventSelect(this.hass, this.activeEntityId());
    const video = event?.currentTarget;
    // A transient startup failure otherwise loses the timeline and makes PiP
    // depend on HA's MJPEG canvas. Never restart an already playing recording.
    const retryRingStartup = this.hass?.entities?.[this.activeEntityId()]?.platform === "ring"
      && this.activeEntityId().startsWith("camera.")
      && this.mediaStatus === "pending"
      && video instanceof HTMLVideoElement
      && !this.recordingPlayback.has(video)
      && video.error?.code !== 1 // MEDIA_ERR_ABORTED
      && video.error?.code !== 3; // MEDIA_ERR_DECODE
    const sourceMarker = mqtt ? this.activeEntity()?.state : recordingSourceMarker(this.activeEntity());
    if ((mqtt || retryRingStartup) && sourceMarker !== undefined
      && recordingUrlIsReady(this.activeEntity())
      && this.recordingPlaybackRetriedSource !== sourceMarker) {
      this.recordingPlaybackRetriedSource = sourceMarker;
      this.lifecycle.dispose();
      this.recordingVideoFailed = false;
      this.statusAnnouncement = localize(this.hass, "viewer.loading_recording");
      this.startMedia();
      return;
    }
    if (mqtt) {
      const compatibleOption = transcodedRecordingOption(this.activeEntity());
      if (
        compatibleOption !== undefined
        && !this.recordingTranscodeFallbackAttempted
      ) {
        // If another browser rejects Ring's direct delivery path, request the
        // matching Ring-MQTT transcoded event before surfacing an error.
        this.recordingTranscodeFallbackAttempted = true;
        this.recordingRefreshAttempted = true;
        this.recordingVideoFailed = true;
        void this.refreshRingMqttRecording(compatibleOption);
        return;
      }
      this.recordingVideoFailed = true;
      this.statusAnnouncement = localize(this.hass, "viewer.refreshing_recording");
      this.startMedia();
      return;
    }
    if (this.activeEntityId().startsWith("select.")) {
      this.failRecordingPreparation("viewer.recording_playback_failed");
      return;
    }
    // The Ring URL is temporary and can expire between state refreshes. Fall
    // back to Home Assistant's authenticated MJPEG renderer for this attempt.
    this.recordingVideoFailed = true;
    this.statusAnnouncement = localize(this.hass, "viewer.trying_ha");
    this.startMedia();
  };

  private handleRecordingCanPlay = (event: Event): void => {
    const video = event.currentTarget;
    const session = this.session;
    if (
      !(video instanceof HTMLVideoElement)
      || this.recordingPlayback.has(video)
      || !this.isCurrentRecording(video, session)
    ) {
      return;
    }

    this.enforceNormalRecordingRate(video);
    this.recordingPlayback.add(video);
    void this.playRecording(video, session);
  };

  private handleRecordingPlay = (event: Event): void => {
    const video = event.currentTarget;
    if (!(video instanceof HTMLVideoElement) || !this.isCurrentRecording(video, this.session)) {
      return;
    }
    this.enforceNormalRecordingRate(video);
    video.controls = this.showControls;
    this.statusAnnouncement = localize(
      this.hass,
      this.recordingMuted
        ? "viewer.recording_loaded_muted"
        : "viewer.recording_loaded_audio",
    );
  };

  private handleRecordingRateChange = (event: Event): void => {
    const video = event.currentTarget;
    if (!(video instanceof HTMLVideoElement) || !this.isCurrentRecording(video, this.session)) {
      return;
    }
    this.enforceNormalRecordingRate(video);
  };

  private enforceNormalRecordingRate(video: HTMLVideoElement): void {
    if (video.defaultPlaybackRate !== 1) video.defaultPlaybackRate = 1;
    if (video.playbackRate !== 1) video.playbackRate = 1;
  }

  private handleRecordingVolumeChange = (event: Event): void => {
    const video = event.currentTarget;
    if (!(video instanceof HTMLVideoElement) || !this.isCurrentRecording(video, this.session)) {
      return;
    }
    this.recordingMuted = video.muted;
  };

  private handleRecordingPause = (event: Event): void => {
    const video = event.currentTarget;
    if (!(video instanceof HTMLVideoElement) || !this.isCurrentRecording(video, this.session)) {
      return;
    }
    video.controls = this.showControls;
  };

  private handleRecordingEnded = (event: Event): void => {
    const video = event.currentTarget;
    if (!(video instanceof HTMLVideoElement) || !this.isCurrentRecording(video, this.session)) {
      return;
    }
    video.controls = this.showControls;
  };

  private isCurrentRecording(video: HTMLVideoElement, session: number): boolean {
    return this.acceptsMediaEvent()
      && this.mode === "last_recording"
      && session === this.lifecycle.current()
      && video.isConnected
      && video === this.renderRoot.querySelector(".video-fallback");
  }

  private async playRecording(video: HTMLVideoElement, session: number): Promise<void> {
    try {
      await video.play();
    } catch {
      if (!this.isCurrentRecording(video, session)) return;
      // canplay proves that the URL loaded. A play() rejection here is a
      // browser policy decision, not a broken Ring recording. Preserve the
      // configured mute preference and let the native Play control provide
      // the required user gesture.
      this.lifecycle.clearTimeout();
      video.controls = this.showControls;
      this.mediaStatus = this.showControls ? "ready" : "playback-blocked";
      this.statusAnnouncement = localize(
        this.hass,
        this.recordingMuted
          ? "viewer.recording_manual_playback"
          : "viewer.recording_audio_blocked",
      );
      return;
    }
    // A resolved/rejected promise from a removed player must never update a
    // reopened dialog or cancel the timeout belonging to a newer Live session.
    if (this.isCurrentRecording(video, session)) this.handleMediaReady();
  }

  private handleMediaError = (event: CustomEvent<NativeAdapterFailure>): void => {
    if (!this.acceptsMediaEvent(event) || event.detail !== "component-unavailable") return;
    // Native candidate/autoplay fallback is owned by HA. This adapter only
    // reports component availability; stalled playback uses our session timer.
    this.clearAutomaticLiveRecovery();
    this.lifecycle.clearTimeout();
    this.mediaStatus = "compatibility";
    this.statusAnnouncement = localize(this.hass, "viewer.native_unavailable_title");
  };

  private handleRingWebRtcError = (event: Event): void => {
    if (!this.acceptsMediaEvent(event) || this.mode !== "live" || !this.config?.two_way_audio) return;
    this.failMedia();
  };

  private handleRingWebRtcStatus = (
    event: CustomEvent<RingWebRtcStatus>,
  ): void => {
    if (
      !this.acceptsMediaEvent(event)
      || event.currentTarget !== this.renderRoot.querySelector("ring-view-ring-webrtc-player")
      || this.mode !== "live"
      || !this.config?.two_way_audio
    ) {
      return;
    }
    if (event.detail.message
      && event.detail.message !== localize(this.hass, "talkback.connecting")
      && event.detail.message !== localize(this.hass, "talkback.temporarily_disconnected")) {
      this.setViewerFeedback(
        "session",
        event.detail.message,
        event.detail.kind,
      );
    } else {
      this.clearViewerFeedback("session");
    }
  };

  private handleLiveResumeRequired = (event: Event): void => {
    if (!this.acceptsMediaEvent(event) || this.mode !== "live") return;
    this.liveDisconnected = this.hass?.connection?.connected === false;
    this.waitForLiveResume();
  };

  private waitForLiveResume(): void {
    this.cancelDoorHold();
    this.cancelTalkPress();
    this.clearAutomaticLiveRecovery();
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.session = this.lifecycle.current();
    this.automaticLiveRetry = false;
    this.mediaStatus = "awaiting-resume";
    this.clearViewerFeedback("session");
    this.talkbackReady = false;
    this.talkbackRequesting = false;
    this.talkbackTalking = false;
    this.statusAnnouncement = localize(this.hass, "viewer.resume_live");
  }

  private backendStarting(): boolean {
    const state = this.hass?.config?.state;
    return state === "STARTING" || state === "NOT_RUNNING";
  }

  // During HA startup the restored URL can precede the camera registry.
  // Keep the existing single muted attempt, without starting an idle card.
  private waitForCamera(): void {
    if (this.waitingForCamera) return;
    this.cancelDoorHold();
    this.pip.reset();
    if (!this.open) return;
    this.waitForLiveResume();
    this.automaticLiveRecovery = "waiting";
    this.waitingForCamera = true;
    this.statusAnnouncement = localize(this.hass, "viewer.badge_reconnecting");
    this.cameraWaitTimer = window.setTimeout(() => {
      if (!this.waitingForCamera) return;
      this.clearAutomaticLiveRecovery();
      if (entityIsUnavailable(this.activeEntity())) {
        this.mediaStatus = "error";
        this.statusAnnouncement = localize(this.hass, "viewer.entity_unavailable");
      } else {
        this.waitForLiveResume();
      }
    }, 30_000);
  }

  private prepareAutomaticLiveResume(): void {
    this.waitForLiveResume();
    this.automaticLiveRecovery = "waiting";
    if (entityIsUnavailable(this.activeEntity())) this.waitForCamera();
    this.tryAutomaticLiveResume();
  }

  private tryAutomaticLiveResume = (): void => {
    if (
      this.automaticLiveRecovery !== "waiting"
      || !this.open || !this.isConnected || this.mode !== "live"
      || this.mediaStatus !== "awaiting-resume" || this.pageUnloading
    ) return;
    const connection = this.hass?.connection;
    if (this.recoveryConnection !== connection) {
      this.recoveryConnection?.removeEventListener?.("ready", this.handleRecoveryConnectionReady);
      this.recoveryConnection = connection;
      connection?.addEventListener?.("ready", this.handleRecoveryConnectionReady);
    }
    if (
      document.hidden || connection?.connected === false
      || (this.config?.two_way_audio && !connection)
      || entityIsUnavailable(this.activeEntity())
    ) return;
    this.clearAutomaticLiveRecovery();
    // Consume the single attempt before mounting any renderer. Readiness,
    // visibility and repeated HA updates cannot create another session.
    this.automaticLiveRecovery = "attempting";
    this.liveMuted = true;
    this.statusAnnouncement = localize(this.hass, "viewer.connecting_live");
    this.startMedia();
  };

  private handleRecoveryConnectionReady = (): void => {
    // HA iterates its live listener array. Unregistering in that callback can
    // skip another consumer; defer consumption and cleanup until dispatch ends.
    queueMicrotask(this.tryAutomaticLiveResume);
  };

  private clearAutomaticLiveRecovery(): void {
    window.clearTimeout(this.cameraWaitTimer);
    this.cameraWaitTimer = undefined;
    this.waitingForCamera = false;
    this.automaticLiveRecovery = undefined;
    this.recoveryConnection?.removeEventListener?.("ready", this.handleRecoveryConnectionReady);
    this.recoveryConnection = undefined;
  }

  private resumeLive = (): void => {
    if (!this.open || this.mode !== "live" || this.mediaStatus !== "awaiting-resume") return;
    if (this.inline) this.claimInlineLive(true);
    this.clearAutomaticLiveRecovery();
    this.resetMediaAttempt();
    this.startMedia();
    void this.updateComplete.then(() => this.focusInitialControl());
  };

  private handlePlaybackBlocked = (event: Event): void => {
    if (!this.acceptsMediaEvent(event) || this.mode !== "live") return;
    // A connected stream waiting for Play is not a failed connection. Keep
    // that player mounted, expose its Play button, and stop the failure timer.
    this.lifecycle.clearTimeout();
    this.mediaStatus = "playback-blocked";
    this.statusAnnouncement = localize(this.hass, "viewer.resume_live");
  };

  private failMedia(): void {
    this.cancelDoorHold();
    this.cancelTalkPress();
    // The failed player is being removed, including its message expiry
    // timer. A native retry never sends ring-webrtc-status to clear it.
    // The recovery badge or the final Retry panel now owns stream errors.
    this.clearViewerFeedback("session");
    if (this.automaticLiveRecovery === "attempting") {
      // Keep v0.5.8's proven manual path if this one attempt cannot recover.
      // Autoplay rejection uses playback-blocked instead and retains the peer.
      this.waitForLiveResume();
      return;
    }
    if (
      this.automaticLiveRetry
      && this.mode === "live"
      && this.retryCount < 1
    ) {
      this.retryCount += 1;
      this.scheduleLiveReconnect(LIVE_RETRY_DELAY_MS);
      return;
    }
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.session = this.lifecycle.current();
    this.mediaStatus = "error";
    this.statusAnnouncement =
      this.mode === "live"
        ? localize(this.hass, "viewer.live_failed")
        : localize(this.hass, "viewer.recording_unavailable");
  }

  private scheduleLiveReconnect(delay: number): void {
    this.lifecycle.dispose();
    this.session = this.lifecycle.current();
    this.mediaStatus = "retrying";
    this.statusAnnouncement = localize(this.hass, "viewer.retrying_live");
    this.lifecycle.scheduleTimeout(() => this.startMedia(), delay);
  }

  private retry = (): void => {
    this.clearAutomaticLiveRecovery();
    this.resetMediaAttempt();
    this.startMedia();
  };

  private startRecording = (): void => {
    if (this.mode !== "last_recording" || this.recordingStarted) return;
    this.inlineStarted = true;
    this.recordingStarted = true;
    this.startMedia();
  };

  private startInlineLive = (): void => {
    if (!this.inline || this.mode !== "live" || this.inlineStarted) return;
    this.inlineStarted = true;
    this.startMedia();
  };

  private openMoreInfo = (): void => {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId: this.activeEntityId() },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private activeEntityId(): string {
    return this.mode === "live"
      ? this.config!.live_entity || this.config!.snapshot_entity || ""
      : this.config!.recording_entity;
  }

  private activePosterEntityId(): string {
    if (this.inline && !this.inlineStarted && this.dashboardPoster) return this.dashboardPoster;
    return this.mode === "last_recording"
      ? recordingPosterEntityId(this.hass!, this.config!)
      : this.activeEntityId();
  }

  private activeEntity(): HassEntity | undefined {
    return this.hass?.states[this.activeEntityId()];
  }

  private dialogTitle(): string {
    if (this.config?.name?.trim()) return this.config.name.trim();
    return friendlyName(
      this.hass?.states[primary(this.config!)],
      localize(this.hass, "common.camera"),
    );
  }

  private handleBackdrop = (event: PointerEvent): void => {
    if (this.menuOpen) return this.dismissMenu();
    if (event.target === event.currentTarget) this.close();
  };

  private expand = (): void => {
    if (!this.inline || !this.config) return;
    this.dispatchEvent(
      new CustomEvent("ring-view-expand", {
        detail: { mode: this.mode, ringingUntil: this.ringingUntil },
        bubbles: true,
        composed: true,
      }),
    );
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.menuOpen && (event.key === "Escape" || event.key === "Tab")) {
      event.preventDefault();
      event.stopPropagation();
      this.dismissMenu();
      return;
    }
    if (this.inline) return;
    if (event.key === "Escape") {
      if (document.fullscreenElement) return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = this.focusableElements();
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    let activeElement = this.shadowRoot?.activeElement;
    while (activeElement?.shadowRoot?.activeElement) activeElement = activeElement.shadowRoot.activeElement;
    if (event.shiftKey && (activeElement === first || activeElement?.classList.contains("dialog"))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  private handleTabKeyDown = (event: KeyboardEvent): void => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next: CameraMode =
      event.key === "ArrowLeft" || event.key === "Home" ? "last_recording" : "live";
    this.selectMode(next);
    void this.updateComplete.then(() => {
      const selector = next === "live" ? ".mode-button.live" : ".mode-button.recording";
      this.renderRoot.querySelector<HTMLElement>(selector)?.focus();
    });
  };

  private focusableElements(): HTMLElement[] {
    const selector = 'button:not([disabled]), [href], video[controls], [tabindex]:not([tabindex="-1"])';
    return Array.from(
      this.renderRoot.querySelectorAll<HTMLElement>(
        `${selector}, ring-view-ring-webrtc-player`,
      ),
    ).flatMap((element) => element.localName === "ring-view-ring-webrtc-player"
      ? element.classList.contains("pending") ? [] : Array.from(element.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? [])
      : [element]
    ).filter((element) => element.offsetParent !== null);
  }

  private focusInitialControl(): void {
    if (this.inline || this.minimized) return;
    this.renderRoot.querySelector<HTMLElement>(".dialog")?.focus({ preventScroll: true });
  }

  private attachGlobalListeners(): void {
    document.addEventListener("visibilitychange", this.handleVisibilityChange);
    window.addEventListener("pagehide", this.handlePageHide);
    window.addEventListener("pageshow", this.handlePageShow);
    window.addEventListener("blur", this.handleWindowBlur);
  }

  private detachGlobalListeners(): void {
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    window.removeEventListener("pagehide", this.handlePageHide);
    window.removeEventListener("pageshow", this.handlePageShow);
    window.removeEventListener("blur", this.handleWindowBlur);
  }

  private handleWindowBlur = (): void => {
    this.dismissMenu(false);
    this.cancelDoorHold();
    this.cancelTalkPress();
  };

  private handlePageHide = (): void => {
    this.pageUnloading = true;
    this.pip.reset();
    this.cancelRecordingPreparation(true);
    this.resetVisitorActions();
    this.resetSnapshotAction();
    if (this.inline) {
      this.suspendInline();
      return;
    }
    if (!this.open || this.mode !== "live") return;
    this.renderRoot.querySelector<RingViewRingWebRtcPlayer>("ring-view-ring-webrtc-player")?.stopTalking();
    this.waitForLiveResume();
  };

  private handlePageShow = (event: PageTransitionEvent): void => {
    const returning = this.pageUnloading;
    this.pageUnloading = false;
    if (this.inline) {
      this.updateInlineActivity();
      return;
    }
    if (returning && event.persisted && this.open && this.mode === "live") {
      this.prepareAutomaticLiveResume();
    }
  };

  private handleVisibilityChange = (): void => {
    if (!this.open) return;
    if (this.inline) {
      this.updateInlineActivity();
      return;
    }
    if (document.hidden) {
      this.cancelDoorHold();
      this.cancelTalkPress();
    }
    if (this.pip.active) return;
    if (this.automaticLiveRecovery === "waiting") {
      this.tryAutomaticLiveResume();
      return;
    }
    if (document.hidden && this.automaticLiveRecovery === "attempting") {
      this.waitForLiveResume();
      return;
    }
    if (this.mediaStatus === "awaiting-resume") return;
    if (!this.suspended && this.mode === "live" && this.activeTalkback === "ring_view") return;
    if (document.hidden) {
      this.suspendViewer();
    } else if (this.suspended) {
      this.suspended = false;
      this.startMedia();
    }
  };

  private suspendViewer(): void {
    this.cancelRecordingPreparation(true);
    this.lifecycle.dispose();
    this.session = this.lifecycle.current();
    this.suspended = true;
    this.mediaStatus = "idle";
  }

  private updateInlineActivity(): void {
    const visible = this.inlineVisible && document.visibilityState !== "hidden";
    if (!visible && this.pip.active) {
      this.cancelDoorHold();
      this.cancelTalkPress();
    }
    const active = (visible || this.pip.active) && !this.pageUnloading;
    if (active === this.inlineActive) return;
    this.inlineActive = active;
    if (!this.inline || !this.open) return;
    if (!active) {
      this.suspendInline();
      return;
    }
    this.suspended = false;
    if (this.inlineStarted) this.startMedia();
  }

  private suspendInline(): void {
    this.inlineActive = false;
    if (!this.inline || !this.open) return;
    this.resetVisitorActions();
    this.clearAutomaticLiveRecovery();
    this.cancelRecordingPreparation(true);
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.session = this.lifecycle.current();
    this.suspended = true;
    this.mediaStatus = "idle";
  }

  private detectDoorbellEvent(previous?: HomeAssistant): void {
    const entityId = this.config?.doorbell_entity;
    if (!entityId || !this.hass) return;
    const after = this.hass.states[entityId];
    const before = previous?.states[entityId] ?? this.lastDoorbellEntity;
    this.lastDoorbellEntity = after;
    if (!isDoorbellRingTransition(entityId, before, after)) return;
    this.setRingingUntil(doorbellPressedAt(after) + RING_ALERT_DURATION_MS);
  }

  private setRingingUntil(until?: number): void {
    if (this.ringAlertTimer !== undefined) {
      window.clearTimeout(this.ringAlertTimer);
      this.ringAlertTimer = undefined;
    }
    const remaining = until === undefined ? 0 : until - Date.now();
    this.ringingUntil = remaining > 0 ? until : undefined;
    if (this.ringing && remaining > 0) this.requestUpdate();
    this.ringing = remaining > 0;
    if (!this.ringing) {
      this.syncUrl();
      return;
    }
    this.ringAlertTimer = window.setTimeout(() => {
      this.ringing = false;
      this.ringingUntil = undefined;
      this.ringAlertTimer = undefined;
      this.syncUrl();
    }, remaining);
  }

  private syncUrl(): void {
    if (this.inline || this.minimized || !this.open || !this.config || !this.returnUrl) return;
    if (stillOnly(this.config)) return;
    const viewerUrl = createRingViewUrl(this.returnUrl, {
      cardId: this.cardId,
      liveEntity: this.config.live_entity,
      recordingEntity: this.config.recording_entity,
      mode: this.mode,
      ringingUntil: this.ringingUntil,
    });
    // `refreshUrl` is the same Home Assistant history convention used to
    // recover a useful URL when a dialog-owning document is rebuilt.
    replaceCurrentUrl(viewerUrl, viewerUrl);
  }

  private finishClose(restoreFocus = true, notifyManager = true): void {
    if (!this.open) return;
    const wasInline = this.inline;
    this.clearLiveConfirmation();
    if (this.minimized) notifyManager = false;
    this.open = false;
    this.setMinimized(false);
    this.pip.reset();
    this.clearAutomaticLiveRecovery();
    const opener = this.opener;
    const returnUrl = this.returnUrl;
    const config = this.config;
    this.renderRoot
      .querySelector<RingViewRingWebRtcPlayer>("ring-view-ring-webrtc-player")
      ?.stopTalking();
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.session = this.lifecycle.current();
    this.mediaStatus = "idle";
    unregisterActiveRingViewDialog(this);
    this.suspended = false;
    this.resetMediaAttempt();
    this.automaticLiveRetry = true;
    this.recordingStarted = true;
    this.statusAnnouncement = "";
    this.resetVisitorActions();
    this.resetSnapshotAction();
    this.setRingingUntil();
    this.lastDoorbellEntity = undefined;
    this.detachGlobalListeners();
    if (notifyManager && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    if (
      notifyManager
      && returnUrl
      && config
      && ringViewUrlMatchesConfig(decodeRingViewUrl(), config)
    ) {
      replaceCurrentUrl(returnUrl, null);
    }
    if (!wasInline) {
      this.dispatchEvent(
        new CustomEvent("viewer-closed", { bubbles: true, composed: true }),
      );
    }
    if (notifyManager) this.notifyDialogClosed();
    this.config = undefined;
    this.activeClip = undefined;
    this.supersededClipUrl = undefined;
    this.returnUrl = undefined;
    this.inlineStarted = true;
    if (restoreFocus && opener?.isConnected) opener.focus();
    this.opener = undefined;
  }

  private notifyDialogClosed(): void {
    this.dispatchEvent(new CustomEvent("dialog-closed", {
      detail: { dialog: RING_VIEW_DIALOG_TAG }, bubbles: true, composed: true,
    }));
  }

  private icon(path: string): TemplateResult {
    return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`;
  }

  private claimInlineLive(takeOver = false): boolean {
    const entityId = this.config?.live_entity;
    if (!this.inline || !entityId) return true;
    const current = inlineLiveOwners.get(entityId);
    if (current && current !== this) {
      if (!takeOver) return false;
      current.pauseForInlineTakeover();
    }
    inlineLiveOwners.set(entityId, this);
    return true;
  }

  private releaseInlineLive(): void {
    const entityId = this.config?.live_entity;
    if (entityId && inlineLiveOwners.get(entityId) === this) {
      inlineLiveOwners.delete(entityId);
    }
  }

  private pauseForInlineTakeover(): void {
    if (!this.inline || !this.open || this.mode !== "live") return;
    this.resetVisitorActions();
    this.clearAutomaticLiveRecovery();
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.session = this.lifecycle.current();
    this.automaticLiveRetry = false;
    this.mediaStatus = "awaiting-resume";
    this.statusAnnouncement = localize(this.hass, "viewer.resume_live");
  }

}

const inlineLiveOwners = new Map<string, RingViewDialog>();

declare global {
  interface HTMLElementTagNameMap {
    "ring-view-dialog": RingViewDialog;
  }
}
