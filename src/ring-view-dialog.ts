import { LatestClip, archiveHls, latestRecording, preparePlayback, retryRecording } from "./media/latest-recording";
import { archiveStart, pastFrame, type Recording, type Playback } from "./media/history";
import { capabilities } from "./utilities/camera-capabilities";
import "./recording-history";
import type { RecordingHistory } from "./recording-history";
import { doorVisible, idleDoorIcon, visitorControls } from "./visitor-controls";
import { LiveRecoveryController } from "./controllers/live-recovery";
import { PlaybackController, RECORDING_REFRESH_TIMEOUT_MS } from "./controllers/playback";
import type { ActionHost } from "./controllers/action-host";
import { DoorAccessController } from "./controllers/door-access";
import { needsRecordingCors } from "./media/recording-frame";
import { SnapshotController } from "./controllers/snapshot";
import { viewerInputsChanged } from "./utilities/viewer-inputs";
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
  mdiMicrophone,
  mdiPictureInPictureBottomRight, mdiPictureInPictureBottomRightOutline, mdiPlayBoxMultipleOutline,
  mdiPlay, mdiRefresh, mdiVideoOutline, mdiHistory, mdiOpenInNew,
} from "@mdi/js";
import { LitElement, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { keyed } from "lit/directives/keyed.js";
import { styleMap } from "lit/directives/style-map.js";
import { customElement, property, state } from "lit/decorators.js";
import "./activity-time";
import { aspectRatioCss, aspectRatioNumber } from "./config";
import {
  RING_VIEW_DIALOG_TAG,
  registerActiveRingViewDialog,
  conflictingViewer,
  notificationCards,
  showRingViewDialog,
  type RingViewDialogParams,
  unregisterActiveRingViewDialog,
} from "./dialog-controller";
import {
  localize,
  type TranslationKey,
} from "./localize";
import "./media/native-camera-adapter";
import "./media/ring-webrtc-player";
import type {
  NativeAdapterFailure,
  NativeMediaCapabilities,
  NativeConnection,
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
import { DashboardPreview } from "./media/dashboard-preview";
import { posterUrl } from "./media/poster-provider";
import { cameraHeader, dashboardToolbarPosition, ToolbarSize, type Overflow, mediaAction, modeSwitch, openLivePrompt, ringIndicator, type PlaybackStatus } from "./dashboard-controls";
import { dialogStyles } from "./styles";
import type {
  CameraMode,
  DashboardStart,
  HassEntity,
  HomeAssistant,
  NormalizedConfig,
} from "./types";
import { activityEntityId, resolveActivityTimestamp } from "./utilities/activity-time";
import { RingAlert, ringExpiry } from "./utilities/doorbell";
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
  isRingMqttEventSelect,
  newestRingMqttRecordingSelection,
  recordingPosterRevision,
  recordingPosterEntityId,
  recordingSourceMarker,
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
type ViewerFeedbackSource = "download" | "door" | "snapshot" | "session" | "pip";
interface ViewerFeedback {
  source: ViewerFeedbackSource;
  message: string;
  kind: "status" | "error";
}
const LIVE_TIMEOUT_SECONDS = 20;
const LIVE_RETRY_DELAY_MS = 2_500;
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
  private notificationCamera?: string;
  @state() private doorRestoreBlocked = false;

  @state() private ringing = false;
  private readonly dashboardPreview = new DashboardPreview(this);
  @state() private loadedPoster?: string;
  @state() private mode: CameraMode = "last_recording";
  @state() private nativeViewer = false;
  @state() private nativeInfoAvailable = false;
  @state() private nativeControlsHidden = false;
  @state() private visitorHovered = false;
  private inlineLiveSession?: number;
  private inlineLiveTimer?: number;
  @state() private nativeRestarting = false;
  @state() private liveConnection: NativeConnection = "connected";
  private get liveDisconnected(): boolean { return this.liveConnection !== "connected"; }
  @state() private mediaStatus: MediaStatus = "idle";
  @state() private session = 0;
  @state() private suspended = false;
  @state() private browsing = false;
  @state() private streamProtocol?: string;

  private historyFromDashboard = false;
  // A selected recording belongs to this visit only. Keep the original
  // camera mode separate from both the library and the user's saved mode.
  @state() private historyPlayback?: {
    path: Recording[];
    mode: CameraMode; clip?: Recording; started: boolean; liveMuted: boolean;
  };

  private playFromHistory = (event: CustomEvent<{ item: Recording; path: Recording[] }>) => {
    if (!this.browsing || !this.open) return;
    this.historyPlayback = { path: event.detail.path, mode: this.mode, clip: this.selectedClip,
      started: this.recordingStarted, liveMuted: this.liveMuted };
    this.browsing = false;
    this.suspended = document.hidden;
    this.mode = "last_recording";
    this.recordingStarted = true;
    this.selectedClip = event.detail.item;
    this.resetMediaAttempt();
    this.startMedia();
  };

  private backToRecordings = () => {
    const origin = this.historyPlayback;
    if (!origin) return;
    this.openHistory();
    if (!this.browsing) return;
    this.historyPlayback = undefined;
    this.mode = origin.mode;
    this.selectedClip = origin.clip;
    this.recordingStarted = origin.started;
    this.liveMuted = origin.liveMuted;
    this.resetMediaAttempt();
  };

  private openHistory = (): void => {
    if (!this.open || this.browsing || this.pip.active || this.pip.busy) return;
    if (this.inline) return this.requestExpanded(true);
    this.browsing = true;
    this.dismissMenu(false);
    this.snapshots.reset();
    this.resetVisitorActions();
    this.recovery.clear();
    this.pip.reset();
    this.suspendViewer();
    this.releaseInlineLive();
    this.statusAnnouncement = "";
  };

  private exitHistory = (): void => {
    if (!this.open || !this.browsing) return;
    if (this.historyFromDashboard) return this.close();
    this.browsing = false;
    this.suspended = document.hidden;
    this.startMedia();
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(".history, .overflow")?.focus());
  };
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
  @state() private feedbackBySource: Partial<Record<ViewerFeedbackSource, ViewerFeedback>> = {};
  @state() private inlineStarted = true;
  @state() private autoAspectRatio?: number;

  private readonly toolbarSize = new ToolbarSize(this);
  @state() private menuKind?: "snapshot" | "more";
  private get menuOpen() { return !!this.menuKind; }
  private menuResize?: ResizeObserver;
  // Explicit redraws can be batched with a hass-only update by Lit.
  @state() private viewRevision = 0;
  private invalidateView(): void { this.viewRevision += 1; }

  private readonly actions: ActionHost = this.createActionHost();
  private createActionHost(): ActionHost {
    const view = this;
    return {
      get hass() { return view.hass; },
      get config() { return view.config; },
      get open() { return view.open; },
      requestUpdate: () => this.invalidateView(),
      setViewerFeedback: (source, message, kind) => this.setViewerFeedback(source, message, kind),
      clearViewerFeedback: source => this.clearViewerFeedback(source),
    };
  }

  private readonly door = new DoorAccessController(
    this.actions, () => this.doorRestoreBlocked, () => this.doorWaitingForLiveVideo(),
  );
  private readonly snapshots = new SnapshotController(
    this.actions, () => this.mode === "live", restore => this.dismissMenu(restore),
  );

  private readonly recovery = new LiveRecoveryController(
    this.actions,
    () => this.open && this.isConnected && this.mode === "live"
      && this.mediaStatus === "awaiting-resume" && !this.pageUnloading,
    () => this.mediaUnavailable(),
    () => {
      this.liveMuted = true;
      this.statusAnnouncement = localize(this.hass, "viewer.connecting_live");
      this.startMedia();
    },
    () => {
      if (this.mediaUnavailable()) {
        this.mediaStatus = "error";
        this.statusAnnouncement = localize(this.hass, "viewer.entity_unavailable");
      } else {
        this.waitForLiveResume();
      }
    },
  );
  private readonly playback = new PlaybackController(() => this.hass);
  private lifecycle = new StreamLifecycle();
  private autoAspectRatioSource?: "poster" | "media" | "held";
  private opener?: HTMLElement;
  private returnUrl?: string;
  private readonly ringAlert = new RingAlert(() => this.setRingingUntil());
  private ringingUntil?: number;
  private lastDoorbellEntity?: HassEntity;
  private recordingPlaybackRetriedSource?: string;
  private automaticLiveRetry = true;
  private pageUnloading = false;
  private talkPointerId?: number;
  private talkKey?: string;
  private recordingRefreshAttempted = false;
  private recordingTranscodeFallbackAttempted = false;
  private newestRecordingMarker?: string;
  private recordingRefreshToken = 0;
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
    this.notificationCamera = params.notificationCamera;
    this.cardId = params.restored && !params.notificationCamera ? params.cardId : rememberViewer(params.config);
    this.unscopedRestore = Boolean(params.restored && params.cardId === undefined);
    this.doorRestoreBlocked = Boolean(params.restored && params.cardId !== undefined
      && rememberedViewer(params.cardId) !== viewerIdentity(params.config));
    this.checkRestoreAccess();
    this.resetAutoAspectRatio();
    this.opener = params.opener;
    this.returnUrl = params.returnUrl ?? removeRingViewUrl(currentUrl());
    this.selectedClip = params.mode === "last_recording" && !this.config.recording_entity
      ? params.archiveClip : undefined;
    this.mode = bothModes(this.config) || this.selectedClip ? params.mode : this.config.recording_entity ? "last_recording" : "live";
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
    this.snapshots.reset();
    this.lastDoorbellEntity = this.config.doorbell_entity
      ? this.hass.states[this.config.doorbell_entity]
      : undefined;
    this.setRingingUntil(params.ringingUntil);
    this.open = true;
    registerActiveRingViewDialog(this);
    this.syncUrl();
    this.attachGlobalListeners();
    this.historyFromDashboard = !!params.openHistory;
    if (params.openHistory && capabilities(this.hass, this.config).history) {
      this.openHistory();
      return;
    }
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
    this.notificationCamera = undefined;
    this.doorRestoreBlocked = this.unscopedRestore = false;
    this.config = params.config;
    this.resetAutoAspectRatio(params.aspectRatio);
    this.historyPlayback = undefined;
    this.selectedClip = undefined;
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
    this.snapshots.reset();
    this.lastDoorbellEntity = this.config.doorbell_entity
      ? this.hass.states[this.config.doorbell_entity]
      : undefined;
    this.setRingingUntil(params.ringingUntil);
    this.open = true;
    this.attachGlobalListeners();
    if (this.inlineStarted && this.inlineActive) this.startMedia();
  }

  public setInlineVisible(visible: boolean): void {
    if (visible && !this.inlineVisible) this.dashboardPreview.retry(true);
    this.inlineVisible = visible;
    this.updateInlineActivity();
  }

  public stopInline(): void {
    if (this.inline) this.finishClose(false, false);
  }

  public checkRestoreAccess(): void {
    if (this.notificationCamera && this.config) {
      const matches = notificationCards(this.notificationCamera);
      if (matches.length !== 1 || viewerIdentity(matches[0]!) !== viewerIdentity(this.config)) {
        this.doorRestoreBlocked = true;
        this.door.cancelHold();
        if (this.open && matches.length > 1) this.closeDialog();
      }
    }
    if (this.unscopedRestore && this.config && conflictingViewer(this.config)) {
      this.doorRestoreBlocked = true;
      this.door.cancelHold();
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

  public connectedCallback(): void {
    super.connectedCallback();
    this.door.connect();
  }

  public disconnectedCallback(): void {
    this.door.disconnect();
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
    () => this.invalidateView(),
    () => {
      this.door.cancelHold();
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

  private framePreview?: HTMLCanvasElement;
  @state() private opaqueClip?: string;

  private syncRecordingFrame(): void {
    const active = this.open && this.isConnected && this.mode === "last_recording"
      && this.showControls && this.config?.show_snapshot_button && !this.config.snapshotDisabled
      && this.mediaStatus === "ready" && this.recordingStarted && !this.suspended;
    this.snapshots.frame.bind(active ? this.recordingVideo() : undefined);
  }

  private recordingVideo() {
    return this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback")
      ?? this.renderRoot.querySelector<HTMLElement & {videoElement?: HTMLVideoElement}>("ha-hls-player")?.videoElement
      ?? this.renderRoot.querySelector("ring-view-native-camera-adapter")?.pictureSource?.video;
  }

  private historyFrame(position = 0) {
    if (this.historyPlayback && this.selectedClip && this.hass?.callService) {
      return pastFrame(this.hass, this.selectedClip, this.historyPlayback.path, position);
    }
  }

  private saveHistoryFrame = () => {
    const video = this.recordingVideo();
    return this.snapshots.savePastFrame(video && video.readyState >= 2 && !video.seeking
      ? this.historyFrame(video.currentTime) : undefined);
  };

  private syncPictureSource = (): void => {
    if (this.historyPlayback || !this.open || !this.isConnected || this.mediaStatus !== "ready") {
      this.pip.reset();
      return;
    }
    const native = this.renderRoot.querySelector("ring-view-native-camera-adapter");
    const video = this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback")
      ?? this.renderRoot.querySelector<HTMLElement & {videoElement?: HTMLVideoElement}>("ha-hls-player")?.videoElement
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
    if (this.inline) return this.pip.visible || (this.mediaStatus !== "error" && supportsPictureInPicture());
    if (this.mediaStatus === "ready") return this.pip.visible || this.pip.waitingForVideo;
    return (this.mediaStatus === "pending" || this.mediaStatus === "retrying"
      || this.mediaStatus === "playback-blocked" || this.recordingPreparationActive)
      && supportsPictureInPicture();
  }

  private get showSnapshotMenu(): boolean {
    if (!this.showControls || !this.config?.show_snapshot_button || this.config.snapshotDisabled) return false;
    return this.mode === "live" ? !!this.config.live_entity
      : this.mediaStatus === "ready" && !!(this.snapshots.frame.current() || this.historyFrame());
  }

  private get overlayControls(): boolean {
    return this.inline && !dashboardToolbarPosition(this.config);
  }

  private renderSnapshotTrigger() {
    return mediaAction(this.hass, this.overlayControls, {
      kind: "snapshot", open: this.menuKind === "snapshot", toggle: this.toggleMenu, keyDown: this.handleMenuTrigger,
    });
  }

  private renderOverflow(history: boolean, pip: boolean, snapshots?: TemplateResult) {
    const waiting = this.mediaStatus !== "ready" || !this.pip.visible;
    const hint = waiting ? localize(this.hass, "viewer.pip_waiting") : nothing;
    return html`
      ${history ? html`<button role="menuitem" type="button" @click=${() => {
        this.dismissMenu();
        this.openHistory();
      }}>${this.icon(mdiPlayBoxMultipleOutline)}<span>${localize(this.hass, "history.title")}</span></button>` : nothing}
      ${snapshots}
      ${pip ? html`<button role="menuitem" type="button" ?disabled=${waiting || this.pip.busy}
        title=${hint} aria-description=${hint}
        @pointerdown=${(event: PointerEvent) => { if (!waiting && event.button === 0) this.pip.prepareRecording(); }}
        @click=${this.togglePicture}>
        ${this.icon(mdiPictureInPictureBottomRight)}
        <span>${localize(this.hass, waiting ? "viewer.pip_label" : "viewer.pip_enter")}</span>
      </button>` : nothing}`;
  }

  private renderActionMenu(overflow?: Overflow, history = false, pip = false) {
    const more = this.menuKind === "more";
    if (more ? !overflow : !this.showSnapshotMenu) return nothing;
    const items = more && (overflow !== "all" || !this.showSnapshotMenu)
      ? undefined : this.renderSnapshotItems(more);
    return html`<div role="menu" id="viewer-menu"
      aria-label=${localize(this.hass, more ? "viewer.more_actions" : "snapshot.options")}
      aria-describedby=${items?.hint ? "snapshot-hint" : nothing}
      ?hidden=${!this.menuOpen} @keydown=${this.handleMenuKeys}>
      ${more ? this.renderOverflow(history, pip, items?.content) : items?.content}
    </div>`;
  }

  private renderSnapshotItems(compact: boolean) {
    const frame = this.mode === "last_recording";
    const entityId = frame ? undefined : this.snapshots.entityId();
    const connected = this.hass?.connection?.connected !== false;
    const problem = frame ? undefined : !connected ? "snapshot.connection_failed" : !entityId ? "snapshot.unavailable" : undefined;
    const saveProblem = frame ? this.snapshots.recordingSaveProblem()
      : !this.hass?.callService ? "snapshot.connection_failed" : undefined;
    const downloadBlocked = !frame && !this.hass?.fetchWithAuth;
    const hint = problem ?? saveProblem ?? (downloadBlocked ? "snapshot.download_unavailable" : undefined);
    const working = this.snapshots.status === "working";
    const disabled = !!problem || working || !!this.snapshots.download;
    const preview = !compact && this.menuOpen && entityId
      ? posterUrl(this.hass!, this.hass!.states[entityId], entityId) : undefined;
    const saveAction = compact ? "snapshot.save_named" : "snapshot.save_ha";
    const saveLabel = this.snapshots.message ?? localize(this.hass,
      working ? "snapshot.saving" : problem ?? saveProblem ?? saveAction);
    return { hint, content: html`
      ${compact ? nothing : html`<div class="snapshot-preview" role="presentation">
        ${frame ? this.framePreview ?? nothing : preview ? keyed(preview, html`<img alt="" src=${preview} @error=${(e: Event) => {
          (e.currentTarget as HTMLImageElement).hidden = true;
        }}>`) : nothing}
        <span>${localize(this.hass, frame ? "snapshot.recording" : "snapshot.live")}</span>
      </div>`}
      ${frame && !this.snapshots.frame.current() ? nothing : html`<button type="button" role="menuitem" class="download-action"
        ?disabled=${disabled || downloadBlocked}
        @click=${frame ? this.snapshots.downloadFrame : this.snapshots.downloadImage}>
        ${this.icon(mdiDownload)}
        <span>${localize(this.hass, this.snapshots.download && !working ? "snapshot.downloading" : "snapshot.download")}</span>
      </button>`}
      <button type="button" role="menuitem" class="snapshot-action"
        aria-label=${saveLabel} aria-busy=${String(working)} ?disabled=${disabled || !!saveProblem}
        @click=${frame ? this.snapshots.saveFrame : this.snapshots.capture}>
        ${this.icon(working ? mdiLoading : mdiContentSaveOutline)}
        <span>${localize(this.hass, working ? "snapshot.saving" : saveAction)}</span>
      </button>
      ${hint ? html`<div class="snapshot-hint" id="snapshot-hint">${localize(this.hass, hint)}</div>` : nothing}
    ` };
  }

  private readonly latest = new LatestClip(this, () => this.watchLatest());
  @state() private selectedClip?: Recording;
  @state() private archivePlayback?: Playback;

  private watchLatest() {
    const visible = this.isConnected && this.open && this.showControls && !this.browsing && !this.historyPlayback
      && (!this.inline || this.inlineActive);
    this.latest.watch(visible ? this.hass : undefined, this.config);
  }

  private get hasModes() {
    if (this.historyPlayback) return false;
    return bothModes(this.config!) || !!(this.latest.item || this.selectedClip);
  }

  protected updated(): void {
    this.watchLatest();
    this.syncRecordingFrame();
    // A provider can remove the last action while its menu is open.
    if (!this.menuOpen) return;
    const menu = this.renderRoot.querySelector<HTMLElement>("#viewer-menu");
    if (!menu || !this.menuTrigger()) {
      this.dismissMenu(false);
      this.focusInitialControl();
    } else {
      this.placeMenu();
      if (!this.menuResize && typeof ResizeObserver !== "undefined") {
        this.menuResize = new ResizeObserver(this.placeMenu);
        this.menuResize.observe(menu.parentElement!.closest<HTMLElement>(".body, .viewer-header")!);
      }
    }
  }

  private menuTrigger() {
    return this.renderRoot.querySelector<HTMLButtonElement>(this.menuKind === "more" ? ".overflow" : ".snapshot-camera");
  }

  // Align the menu's end with its trigger. Move it toward the card edge
  // only as far as necessary to fit, including in scaled editor previews.
  private placeMenu = (): void => {
    if (!this.menuOpen) return;
    const menu = this.renderRoot.querySelector<HTMLElement>("#viewer-menu");
    const box = menu?.closest<HTMLElement>(".body, .viewer-header");
    const button = this.menuTrigger();
    if (!menu || !box || !button || !box.clientWidth || !box.clientHeight) return;
    const bounds = box.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    if (!bounds.width || !bounds.height || !anchor.width) return;
    const scale = box.clientWidth / bounds.width;
    menu.style.removeProperty("--menu-right");
    const right = Math.round((bounds.right - anchor.right) * scale);
    const available = box.clientWidth - menu.offsetWidth - 6;
    let inset = Math.max(4, Math.min(right, available));
    let beside = false;
    if (this.overlayControls) {
      // PiP can wrap below Expand, entirely to the right of the menu.
      // Only clear controls in the horizontal path of the popup.
      const edge = bounds.right - inset / scale;
      const rects = [anchor, ...Array.from(box.querySelectorAll(".pip-action, .ring-indicator"),
        control => control.getBoundingClientRect()).filter(rect => rect.width && rect.left < edge)];
      const below = Math.ceil((Math.max(...rects.map(r => r.bottom)) - bounds.top) * box.clientHeight / bounds.height) + 4;
      beside = box.clientHeight - below - 4 < menu.scrollHeight;
      if (beside) inset = Math.ceil((bounds.right - Math.min(...rects.map(r => r.left))) * scale) + 4;
      menu.style.setProperty("--menu-top", below + "px");
    }
    menu.toggleAttribute("data-beside", beside);
    menu.style.setProperty("--menu-right", inset + "px");
  };

  private menuItems(): HTMLButtonElement[] {
    return Array.from(this.renderRoot.querySelectorAll<HTMLButtonElement>('#viewer-menu button:not(:disabled)'));
  }

  private dismissMenu(restore = true): void {
    this.framePreview = undefined;
    if (!this.menuOpen) return;
    const trigger = this.menuTrigger();
    this.menuKind = undefined;
    this.menuResize?.disconnect();
    this.menuResize = undefined;
    if (restore) trigger?.focus({ preventScroll: true });
  }

  private toggleMenu = (): void => this.openMenu("snapshot");
  private toggleOverflow = (): void => this.openMenu("more");

  private openMenu(kind: "snapshot" | "more") {
    if (this.menuKind === kind) return this.dismissMenu();
    if (kind === "snapshot" && this.mode === "last_recording") {
      this.framePreview = this.snapshots.frame.preview();
      if (!this.framePreview) return;
    }
    this.door.cancelHold();
    this.cancelTalkPress();
    this.menuKind = kind;
    void this.updateComplete.then(() => {
      if (this.menuOpen) {
        this.renderRoot.querySelector("#viewer-menu")?.scrollTo?.(0, 0);
        this.menuItems()[0]?.focus({ preventScroll: true });
      }
    });
  };

  private handleMenuTrigger = (event: KeyboardEvent): void => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const kind = (event.currentTarget as Element).matches(".overflow") ? "more" : "snapshot";
    if (this.menuKind !== kind) this.openMenu(kind);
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

  private togglePicture = () => {
    this.dismissMenu();
    this.syncPictureSource();
    void this.pip.toggle(this.inline && this.mode === "live");
  };

  private renderPictureAction(): TemplateResult {
    return mediaAction(this.hass, this.overlayControls, {
      kind: "pip", waiting: this.mediaStatus !== "ready" || !this.pip.visible,
      active: this.pip.active, busy: this.pip.busy,
      prepare: () => this.pip.prepareRecording(),
      toggle: this.togglePicture,
    });
  }

  private connectedToHa?: boolean;

  protected shouldUpdate(changed: PropertyValues<this>): boolean {
    const previous = changed.get("hass") as HomeAssistant | undefined;
    if (!previous || !this.hass || !this.config || changed.size !== 1) return true;
    // A reconnect can mutate the existing HA connection in place.
    return this.dashboardPreview.needsRender || this.connectedToHa !== this.hass.connection?.connected
      || this.recovery.waiting || this.liveDisconnected
      || this.door.status === "holding" || viewerInputsChanged(previous, this.hass, this.config);
  }

  protected willUpdate(changed: PropertyValues<this>): void {
    this.connectedToHa = this.hass?.connection?.connected;
    if (this.browsing) {
      if (changed.has("hass")) this.detectDoorbellEvent(changed.get("hass") as HomeAssistant | undefined);
      return;
    }
    if (this.mediaStatus !== "ready") this.pip.reset();
    else this.syncPictureSource();
    if (!this.open || !this.config) return;
    if (this.overlayControls) this.updateLiveConfirmation();
    else if (this.inlineLiveSession !== undefined) this.clearLiveConfirmation();
    if (changed.has("hass")) {
      this.snapshots.observeUpdate();
      this.playback.observeUpdate();
      this.detectDoorbellEvent(changed.get("hass") as HomeAssistant | undefined);
      if (this.prepareNewestRingMqttRecording()) return;
      this.observeClipTransition();
    }
    if (this.door.status === "holding" && this.door.disabled()) this.door.cancelHold();
    if (!changed.has("hass")) return;
    const entity = this.activeEntity();
    if (!this.selectedClip && entityIsUnavailable(entity) && this.mediaStatus !== "error") {
      if (this.mode === "live" && !this.inline && !this.suspended &&
        (this.recovery.waiting || this.liveDisconnected || this.backendStarting() ||
          this.hass?.connection?.connected === false)) {
        this.waitForCamera();
        this.recovery.tryResume();
        return;
      }
      this.recovery.clear();
      this.pip.reset();
      if (!this.open) return;
      this.lifecycle.dispose();
      this.releaseInlineLive();
      this.session = this.lifecycle.current();
      this.mediaStatus = "error";
      this.statusAnnouncement = localize(this.hass, "viewer.entity_unavailable");
    }
    this.recovery.tryResume();
  }

  protected render() {
    if (!this.inline || this.selectedClip || this.browsing || !this.hass || (!this.open && this.isConnected)) {
      this.dashboardPreview.reset();
    }
    if (!this.open || !this.hass || !this.config) return nothing;
    return this.browsing || this.historyPlayback ? this.renderLibrary() : this.renderViewer();
  }

  private clipSnapshots() {
    if (!this.historyPlayback || !this.showSnapshotMenu || this.snapshots.status === "working" || this.snapshots.download) return;
    const frame = this.snapshots.frame.current();
    return {
      download: frame ? this.snapshots.downloadFrame : undefined,
      save: this.historyFrame() ? this.saveHistoryFrame
        : frame && !this.snapshots.recordingSaveProblem() ? this.snapshots.saveFrame : undefined,
    };
  }

  private renderLibrary() {
    const native = !!customElements.get("ha-dialog");
    const history = html`<ring-view-history .hass=${this.hass} .config=${this.config}
      .snapshots=${this.clipSnapshots()} @history-play=${this.playFromHistory} @history-return=${this.backToRecordings}
      .nativeDialog=${native} .exit=${this.exitHistory} .fromDashboard=${this.historyFromDashboard}
      @keydown=${{ capture: true, handleEvent: this.handleKeyDown }}
      @history-close=${() => this.close()}>
      ${this.historyPlayback ? this.renderMedia(this.renderFeedback()) : nothing}
    </ring-view-history>`;
    return native ? history : html`
      <div class="backdrop" @pointerdown=${this.handleBackdrop}></div>
      <section role="dialog" aria-modal="true" class="dialog history-dialog" tabindex="-1"
        aria-label=${localize(this.hass, "history.recordings")}>${history}</section>`;
  }

  private renderViewer() {
    if (!this.hass || !this.config) return nothing;
    const title = this.dialogTitle();
    const showTitle = !this.inline || this.config.show_name;
    const activityId = this.mode === "last_recording" ? activityEntityId(this.hass, this.config) : undefined;
    const overlay = this.overlayControls;
    const badge = !this.selectedClip && stillOnly(this.config) ? undefined : this.playbackStatus();
    // Keep recovery and the doorbell action clear of lower-priority feedback.
    const feedback = this.inline && (this.ringing && (this.mode !== "live" || !this.inlineStarted)
      || badge?.state === "reconnecting" || badge?.state === "disconnected"
      || this.mediaStatus === "awaiting-resume" || this.mediaStatus === "playback-blocked")
      ? nothing : this.renderFeedback();
    const recordingTime = this.mode === "last_recording" && this.selectedClip && !this.config.activityDisabled && !activityId
      ? archiveStart(this.selectedClip, this.hass.config?.time_zone) : undefined;
    const showActivity = activityId && resolveActivityTimestamp(this.hass, activityId) !== undefined;
    const resolvedAspectRatio = aspectRatioNumber(this.config.aspect_ratio)
      ?? this.autoAspectRatio
      ?? 16 / 9;
    const nativeStatus = this.mode === "live" && customElements.get("ha-camera-stream-badge")
      && badge && (badge.state !== "live" || this.streamProtocol) && ["live", "connecting", "disconnected"].includes(badge.state) && badge.label !== "viewer.badge_unavailable";
    const pill = overlay && badge
      ? nativeStatus ? html`<ha-camera-stream-badge inert aria-hidden="true" .status=${{
            type: badge.state === "live" ? this.streamProtocol : undefined,
            connecting: badge.state === "connecting", disconnected: badge.state === "disconnected",
          }}></ha-camera-stream-badge>` : html`<span class="media-badge" data-status=${badge.state} aria-hidden="true"
          ><span>${localize(this.hass, badge.label)}</span></span>`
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
    let showPip = this.shouldShowPictureAction();
    const position = this.inline ? dashboardToolbarPosition(this.config) : undefined;
    const history = !this.pip.active && !this.pip.busy && capabilities(this.hass, this.config).history;
    const overflowFor = (pip: boolean) => this.toolbarSize.overflow(overlay ? "overlay" : position ? "toolbar" : "viewer",
      this.showControls && this.hasModes, !!history, this.showSnapshotMenu, pip);
    let overflow = overflowFor(showPip);
    if (overflow && showPip && this.pip.nativeMenu) {
      showPip = false;
      overflow = overflowFor(false);
    }
    const header = history || !overlay || this.showControls || showTitle || showActivity || recordingTime !== undefined || this.ringing
      ? cameraHeader({
          overflow, more: { open: this.menuKind === "more",
            toggle: this.toggleOverflow, keyDown: this.handleMenuTrigger },
          overlay, hass: this.hass, title: showTitle ? title : undefined,
          activityId: showActivity ? activityId : undefined, recordingTime, status: badge,
          details: this.nativeViewer && this.nativeInfoAvailable ? this.showStreamInfo : undefined,
          bell: this.renderRingIndicator(),
          doorbell: !this.inline && (!!this.config.doorbell_entity || this.ringing),
          snapshot: this.showSnapshotMenu ? this.renderSnapshotTrigger() : nothing,
          menu: this.inline ? nothing : this.renderActionMenu(overflow, !!history, showPip),
          pip: showPip ? this.renderPictureAction() : nothing,
          modes: this.showControls ? this.renderModeSwitch() : nothing,
          expand: this.inline && this.showControls ? this.expand : undefined,
          close: this.inline ? undefined : this.close,
          history: history ? this.openHistory : undefined,
        }) : nothing;
    return html`
      ${this.inline || this.minimized
        ? nothing
        : html`<div class="backdrop" @pointerdown=${this.handleBackdrop}></div>`}
      <section
        class=${position ? "dialog dashboard-toolbar" : "dialog"}
        ?data-bottom-toolbar=${position === "bottom"}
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
          if (this.menuOpen && !(event.target as Element).closest("#viewer-menu, .more, .overflow, .menu-dismiss")) {
            this.dismissMenu(false);
          }
        }}
      >
        ${!this.inline || position === "top" ? header : nothing}
        <div class="body">
          ${this.renderMedia(feedback)}
          ${this.inline && (feedback !== nothing || pill !== nothing)
            ? html`<div class="dashboard-status">${feedback !== nothing ? feedback : pill}</div>`
            : nothing}
          ${overlay ? header : nothing}
          ${this.inline ? this.renderVisitorActions() : nothing}
          ${this.inline ? this.renderActionMenu(overflow, !!history, showPip) : nothing}
          ${this.menuOpen ? html`<div class="menu-dismiss" @click=${() => this.dismissMenu()}></div>` : nothing}
        </div>
        ${position === "bottom" ? header : nothing}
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
      this.invalidateView();
    }, 1450);
  }

  private clearLiveConfirmation(): void {
    window.clearTimeout(this.inlineLiveTimer);
    this.inlineLiveTimer = undefined;
    this.inlineLiveSession = undefined;
  }

  // Keep the compact visual label independent of detailed audio, recording
  // preparation and recovery announcements in the single polite live region.
  private playbackStatus(): PlaybackStatus | undefined {
    // The blocking layer owns the error message and its recovery action.
    if (this.overlayControls && !this.recovery.waitingForCamera && (this.mediaUnavailable()
      || this.mediaStatus === "error" || this.mediaStatus === "awaiting-resume")) return;
    if (this.recovery.waitingForCamera) return { state: "reconnecting", label: "viewer.badge_reconnecting" };
    if (this.mediaUnavailable() && !this.suspended && (!this.inline || this.inlineStarted)) {
      return { state: "disconnected", label: "viewer.badge_unavailable" };
    }
    if (this.suspended || (this.inline && !this.inlineStarted)
      || (this.ringing && this.mode !== "live") || this.mediaUnavailable()) return;
    if (this.mode === "last_recording") {
      if (this.mediaStatus !== "pending") return;
      return {
        state: "loading", label: "viewer.badge_loading",
        announcement: this.recordingPreparationActive ? undefined : "viewer.loading_recording",
      };
    }
    if (this.mediaStatus === "ready" && this.liveConnection === "unavailable") {
      return { state: "disconnected", label: "viewer.badge_unavailable" };
    }
    if (this.mediaStatus === "error" || (this.liveConnection === "disconnected"
      && ["pending", "ready", "awaiting-resume"].includes(this.mediaStatus))) {
      return {
        state: "disconnected", label: "viewer.badge_disconnected",
        announcement: this.mediaStatus === "ready" ? "talkback.temporarily_disconnected" : undefined,
      };
    }
    if (this.mediaStatus === "retrying"
      || (this.mediaStatus === "ready" && (this.nativeRestarting || this.liveConnection === "reconnecting"))
      || (this.mediaStatus === "pending" && this.retryCount > 0)) {
      return { state: "reconnecting", label: "viewer.badge_reconnecting", announcement: "viewer.retrying_live" };
    }
    if (this.mediaStatus === "pending") {
      return { state: "connecting", label: "viewer.badge_connecting", announcement: "viewer.connecting_live" };
    }
    if (this.overlayControls && this.inlineLiveTimer === undefined) return;
    if (this.mediaStatus === "ready") return {
      state: "live", label: "common.live",
    };
  }

  private renderRingIndicator(): TemplateResult | typeof nothing {
    return this.ringing ? ringIndicator(this.hass, this.ringingUntil) : nothing;
  }

  private renderModeSwitch(): TemplateResult | typeof nothing {
    if (!this.hasModes) return nothing;
    return modeSwitch(this.hass, this.mode, mode => this.selectMode(mode), this.handleTabKeyDown);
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
    // independently so releasing away from the button unpins the dock.
    if (this.nativeViewer && event.pointerType === "mouse") {
      this.visitorHovered = event.type === "pointerenter";
    }
  };

  private get visitorPinned(): boolean {
    return this.talkbackTalking || this.talkbackRequesting || this.talkPointerId !== undefined
      || this.talkKey !== undefined || this.door.status !== "idle";
  }

  private get visitorIdle(): boolean {
    return this.nativeViewer && this.mediaStatus === "ready" && this.nativeControlsHidden
      && !this.visitorHovered && !this.visitorPinned;
  }

  // Preserve the stream's real state and the native badge's information
  // action. Only one secondary message can occupy the status area.
  private renderFeedback(): TemplateResult | typeof nothing {
    if (this.suspended || this.recovery.waitingForCamera || this.mediaUnavailable()
      || this.mediaStatus === "error" || this.mediaStatus === "compatibility") return nothing;
    const talk = this.shouldShowTalkControl();
    let note = this.viewerFeedback;
    let passive = false;
    if (!note || note.kind !== "error") {
      if (this.door.status === "working") {
        note = { source: "door", kind: "status", message: localize(this.hass, this.door.labelKey()) };
      } else if (talk && (this.talkbackRequesting || (!this.inline && this.talkbackTalking))) {
        note = { source: "session", kind: "status", message: localize(this.hass,
          this.talkbackTalking ? "talkback.talking" : "talkback.requesting_microphone") };
      } else if (!note && this.snapshots.status === "working") {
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
        : this.snapshots.status === "success" ? mdiCheckCircleOutline : mdiCameraOutline)}
      <span id=${note.source === "door" ? "ring-view-door-feedback" : nothing}>${note.message}</span>
    </div>`;
  }

  private renderVisitorActions(): TemplateResult | typeof nothing {
    if (this.mediaUnavailable() || this.recovery.waitingForCamera) return nothing;
    const showDoor = this.shouldShowDoorControl();
    const showTalk = this.shouldShowTalkControl();
    if (!showDoor && !showTalk) return nothing;

    const contact = this.door.contactState();
    const status = this.door.status;
    return visitorControls(this.hass, this.config!, {
      native: this.nativeLayout, idle: this.visitorIdle, hover: this.handleVisitorHover,
      resume: this.mediaStatus === "playback-blocked" || this.mediaStatus === "awaiting-resume",
      talk: showTalk ? {
        label: this.talkbackReason ?? (this.talkbackRequesting ? "talkback.requesting_microphone"
          : this.talkbackTalking ? "talkback.release_to_stop"
          : this.talkbackReady ? "talkback.hold_to_talk" : "talkback.connecting_short"),
        disabled: !this.talkbackReady, active: this.talkbackTalking,
        holding: this.talkPointerId !== undefined || this.talkKey !== undefined || this.talkbackRequesting,
        handlers: { down: this.handleTalkPointerDown, end: this.handleTalkPointerEnd,
          keyDown: this.handleTalkKeyDown, keyUp: this.handleTalkKeyUp, blur: this.handleTalkButtonBlur },
      } : undefined,
      door: showDoor ? {
        label: this.door.labelKey(), path: this.doorActionIcon(), disabled: this.door.disabled(),
        contact, holding: contact !== "open" && status === "holding", working: status === "working",
        success: contact !== "open" && status === "success", error: contact !== "open" && status === "error",
        feedback: this.viewerFeedback?.source === "door",
        handlers: { down: this.door.pointerDown, end: this.door.pointerEnd, keyDown: this.door.keyDown,
          keyUp: this.door.keyUp, blur: this.door.blur, click: this.door.click },
      } : undefined,
    });
  }

  private shouldShowDoorControl(): boolean {
    return Boolean(
      this.showControls && !this.doorRestoreBlocked && this.config?.door_entity && !stillOnly(this.config)
      && doorVisible(this.config, this.inline, this.mode === "live")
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

  private liveVideoReady(): boolean {
    return this.mode === "live" && this.mediaStatus === "ready"
      && !this.suspended && !this.liveDisconnected && !this.nativeRestarting;
  }

  private doorWaitingForLiveVideo(): boolean {
    return this.config?.door_control_visibility === "live_only" && !this.liveVideoReady();
  }

  // Cancel synchronously even if recovery arrives before Lit renders the loss.
  private setLiveConnection(connection: NativeConnection): void {
    this.liveConnection = connection;
    if (this.liveDisconnected && this.doorWaitingForLiveVideo()) this.door.cancelHold();
  }

  private doorActionIcon(): string {
    const entity = this.door.entity();
    const contactState = this.door.contactState();
    if (contactState === "open") return mdiDoorOpen;
    if (contactState === "closed") return mdiDoorClosed;
    if (contactState === "unknown") return mdiAlertCircleOutline;
    if (
      entityIsUnavailable(entity)
      || entity?.state === "jammed"
      || (this.config?.door_action === "open" && !supportsLockOpen(entity))
      || this.door.status === "error"
    ) {
      return mdiAlertCircleOutline;
    }
    if (this.door.status === "working") return mdiLoading;
    if (this.door.status === "success") return mdiCheckCircleOutline;
    return idleDoorIcon(this.config!);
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
      this.setLiveConnection(event.detail.disconnected ? "disconnected" : "connected");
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
    if (this.talkPointerId !== undefined || this.talkKey !== undefined) this.invalidateView();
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
    this.invalidateView();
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
    this.invalidateView();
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

  private resetVisitorActions(): void {
    this.cancelTalkPress();
    this.door.reset();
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
    feedback: TemplateResult | typeof nothing,
  ): TemplateResult {
    const entity = this.activeEntity();
    const entityId = this.activeEntityId();
    if (!this.selectedClip && stillOnly(this.config!)) {
      return html`<div class="media-frame" role="group">
        ${this.inline ? this.renderDashboardPoster(entityId, posterUrl(this.hass!, entity, entityId), true)
          : entityIsUnavailable(entity)
          ? html`<div class="state-layer" role="status">${localize(this.hass, "viewer.entity_unavailable")}</div>`
          : html`<img class="poster" src=${posterUrl(this.hass!, entity, entityId)} alt=${this.dialogTitle()}>`}
      </div>`;
    }
    const session = this.session;
    const unavailable = this.mediaUnavailable();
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
    // Media-source artwork may require authentication. The library owns it.
    const poster = this.selectedClip ? "" : posterUrl(
      this.hass!,
      this.hass!.states[posterEntityId],
      posterEntityId,
      posterRevision,
    );
    const { clipKey, fallbackUrl } = this.selectedClip
      ? { clipKey: "archive:" + session, fallbackUrl: this.archivePlayback?.url }
      : this.mode === "last_recording"
      ? this.playback.source(entityId, session, entity,
        this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback"),
        !this.recordingPreparationActive && canRender)
      : { clipKey: "", fallbackUrl: undefined };
    const recordingSelect = this.mode === "last_recording"
      && entityId.startsWith("select.");
    const renderActiveMedia =
      canRender && !this.playback.waitingForClipUrl && ["pending", "ready", "playback-blocked"].includes(this.mediaStatus);
    const useHls = renderActiveMedia && this.archivePlayback?.kind === "hls" && customElements.get("ha-hls-player");
    const useRecordingVideo = Boolean(
      renderActiveMedia && !useHls
      && fallbackUrl
      && !this.recordingVideoFailed
      && !this.recordingPreparationActive,
    );
    const requestCors = useRecordingVideo && this.showControls && this.config!.show_snapshot_button
      && !this.config!.snapshotDisabled && this.opaqueClip !== clipKey && needsRecordingCors(fallbackUrl);
    const useNativeMedia = renderActiveMedia && !this.selectedClip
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
        role=${this.showControls && this.hasModes ? "tabpanel" : "group"}
        @ring-view-media-aspect-ratio=${(event: CustomEvent<MediaAspectRatioDetail>) =>
          this.handlePlayerAspectRatio(event, session)}
        aria-labelledby=${!this.showControls || !this.hasModes ? nothing :
          this.mode === "live" ? "ring-view-tab-live" : "ring-view-tab-recording"
        }
      >
        ${this.inline && !this.selectedClip
          ? this.renderDashboardPoster(posterEntityId, poster, waitingForInitialStart && !unavailable)
          : html`<img
          class="poster"
          style=${styleMap({ visibility: !this.minimized && this.loadedPoster === poster ? "visible" : "hidden" })}
          data-entity-id=${posterEntityId}
          src=${poster || nothing}
          alt=""
          aria-hidden="true"
          @load=${this.handlePosterLoad}
          @error=${this.handlePosterError}
        />`}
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
                        @native-info-available=${this.handleNativeInfo}
                        @native-viewer=${this.handleNativeViewer}
                        @native-controls-layout=${this.handleControlsLayout}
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
                        @native-stream-type=${(e: CustomEvent) => { this.streamProtocol = e.detail?.type; }}
                        @native-connection=${this.handleNativeConnection}
                        @native-video-restarting=${this.handleNativeRestart}
                        @native-video-changed=${() => { this.syncPictureSource(); this.syncRecordingFrame(); }}
                        @native-media-ready=${this.handleMediaReady}
                        @native-media-error=${this.handleMediaError}
                        @native-media-capabilities=${this.handleMediaCapabilities}
                      ></ring-view-native-camera-adapter>
                    `}
              `,
            )
          : nothing}
        ${useHls ? keyed(session, archiveHls(fallbackUrl!, this.recordingMuted, this.mediaStatus === "ready",
          () => { if (session === this.lifecycle.current()) this.handleMediaReady(); },
          () => { if (session === this.lifecycle.current()) this.failMedia(); })) : nothing}
        ${useRecordingVideo
          ? keyed(
              `${clipKey}:recording-video:${requestCors}`,
              html`
              <video
                .defaultMuted=${this.recordingMuted}
                .muted=${this.recordingMuted}
                .defaultPlaybackRate=${1}
                .playbackRate=${1}
                crossorigin=${requestCors ? "anonymous" : nothing}
                .src=${fallbackUrl}
                class=${classMap({
                  "video-fallback": true,
                  pending: this.mediaStatus === "pending",
                })}
                poster=${poster}
                playsinline
                autoplay
                preload="auto"
                .controls=${this.showControls && (!this.selectedClip || this.mediaStatus !== "pending")}
                tabindex=${this.showControls ? "0" : "-1"}
                @canplay=${this.handleRecordingCanPlay}
                @loadedmetadata=${(event: Event) => this.handleRecordingDimensions(event, session)}
                @resize=${(event: Event) => this.handleRecordingDimensions(event, session)}
                @error=${(event: Event) => {
                  const video = event.currentTarget as HTMLVideoElement;
                  if (!this.isCurrentRecording(video, session)) return;
                  // Retry once with ordinary playback before normal Ring/MQTT
                  // recovery. Never reload a playing or paused clip for capture.
                  if (requestCors && !this.playback.started.has(video) && video.error?.code !== 1) {
                    this.opaqueClip = clipKey;
                    return;
                  }
                  this.handleRecordingVideoError(event);
                }}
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
        ${!this.inline && feedback !== nothing
          ? html`<div class="video-status"
              ?data-native=${this.nativeViewer && this.mediaStatus === "ready"}>
              ${feedback}
            </div>`
          : nothing}
        ${this.inline || this.historyPlayback ? nothing : this.renderVisitorActions()}
      </div>
    `;
  }

  private renderStateLayer(
    unavailable: boolean,
    hasRecordingFallback: boolean,
  ): TemplateResult | typeof nothing {
    if (this.historyPlayback && !this.suspended) {
      if (this.mediaStatus === "error") return html`<div class="clip-status" role="alert">
        ${localize(this.hass, "history.playback_failed")}
        ${customElements.get("ha-button")
          ? html`<ha-button @click=${this.retry}>${localize(this.hass, "common.retry")}</ha-button>`
          : html`<button type="button" @click=${this.retry}>${localize(this.hass, "common.retry")}</button>`}
      </div>`;
      if (this.mediaStatus === "pending") return html`<div class="clip-status" role="status">
        ${customElements.get("ha-spinner") ? html`<ha-spinner></ha-spinner>` : localize(this.hass, "history.loading")}
      </div>`;
      return nothing;
    }
    const ringNeedsLiveAction = this.config?.live_entity && this.ringing
      && (this.mode !== "live" || (this.inline && !this.inlineStarted));
    if (ringNeedsLiveAction) {
      const hasVisitorControls =
        this.shouldShowDoorControl() || this.shouldShowTalkControl();
      return openLivePrompt(this.hass, hasVisitorControls, () => this.selectMode("live"));
    }

    if (this.mediaStatus === "playback-blocked" && hasRecordingFallback && !this.showControls) {
      return html`<div class="state-layer blocking-state"><button class="action-button camera-control primary"
        type="button" @click=${() => {
          const video = this.renderRoot.querySelector<HTMLVideoElement>(".video-fallback");
          if (video) void this.playRecording(video, this.session);
        }}>${this.icon(mdiPlay)}<span>${localize(this.hass, "viewer.play_recording")}</span></button></div>`;
    }
    if (this.recovery.waitingForCamera) return nothing;
    if (unavailable) {
      return html`
        <div class="state-layer blocking-state unavailable-state" role="status">
          <div class="state-card">
            ${this.overlayControls || (this.inline && !this.inlineStarted)
              ? html`<div class="state-title" data-status="unavailable">${localize(this.hass, "viewer.badge_unavailable")}</div>`
              : nothing}
            <div class="state-actions">
              <button class="action-button camera-control primary" type="button" @click=${this.retry}>
                ${this.icon(mdiRefresh)}<span>${localize(this.hass, "common.retry")}</span>
              </button>
              ${this.inline ? nothing : this.renderAlternateModeButton()}
            </div>
          </div>
        </div>
      `;
    }

    if (this.inline && !this.inlineStarted) return nothing;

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

    if (this.mode === "live" && this.mediaStatus === "awaiting-resume") {
      return html`
        <div class="state-layer play-layer resume-state">
          <button class="action-button camera-control primary play-recording resume-live" type="button"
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
              <button class="action-button camera-control primary" type="button" @click=${this.openMoreInfo}>
                ${this.icon(mdiOpenInNew)}<span>${localize(this.hass, "viewer.open_ha_camera")}</span>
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
              <button class="action-button camera-control primary" type="button" @click=${this.retry}>
                ${this.icon(mdiRefresh)}<span>${localize(this.hass, "common.retry")}</span>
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
    if (!this.hasModes) return nothing;
    const alternate = this.mode === "live" ? "last_recording" : "live";
    return html`
      <button class="action-button camera-control" type="button" @click=${() => this.selectMode(alternate)}>
        ${this.icon(alternate === "live" ? mdiVideoOutline : mdiHistory)}
        ${localize(
          this.hass,
          alternate === "live" ? "viewer.switch_live" : "viewer.switch_recording",
        )}
      </button>
    `;
  }

  private selectMode(mode: CameraMode): void {
    if (this.historyPlayback || !this.config || !(mode === "live" ? this.config.live_entity : this.config.recording_entity || this.latest.item || this.selectedClip)) return;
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
    this.snapshots.reset();
    this.recovery.clear();
    this.lifecycle.dispose();
    this.releaseInlineLive();
    this.automaticLiveRetry = true;
    // Keep the expanded frame fixed through the rest of this opening.
    // A different video shape fits inside it using the configured fit mode.
    this.resetAutoAspectRatio(this.autoAspectRatio ?? (this.inline ? undefined : 16 / 9));
    this.selectedClip = mode === "last_recording" && !this.config.recording_entity ? this.latest.item : undefined;
    this.mode = mode;
    if (!this.selectedClip) saveMode(this.config, mode);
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

  private async playArchive(clip: Recording, session: number, refresh: boolean) {
    const current = () => this.lifecycle.current() === session && this.mode === "last_recording"
      && this.acceptsMediaEvent() && !this.suspended && !this.browsing && !!this.selectedClip;
    try {
      if (refresh) {
        // A manual Retry from Last recording can pick up a newly finished clip.
        clip = await latestRecording(this.hass!, this.config!).catch(() => undefined) ?? clip;
      } else if (this.retryCount && !this.historyPlayback) {
        clip = await retryRecording(this.hass!, clip, current);
      }
      if (!current()) return;
      this.selectedClip = clip;
      const media = await preparePlayback(this.hass!, clip);
      if (media.kind === "image") throw new Error("Expected video");
      if (current()) this.archivePlayback = media;
    } catch {
      if (current()) this.failMedia();
    }
  }

  private startMedia(refreshArchive = false): void {
    if (this.browsing) return;
    this.streamProtocol = undefined;
    this.playback.resetClip();
    if (!this.selectedClip && this.config && stillOnly(this.config)) {
      this.mediaStatus = "idle";
      return;
    }
    this.nativeViewer = false;
    this.nativeInfoAvailable = false;
    this.visitorHovered = false;
    this.clearControlsLayout();
    this.nativeControlsHidden = false;
    this.nativeRestarting = false;
    this.liveConnection = "connected";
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
    if (this.mediaUnavailable()) {
      if (!this.inline && this.mode === "live" && this.backendStarting()) {
        this.waitForCamera();
        this.recovery.tryResume();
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
    if (this.mode === "last_recording" && !this.selectedClip && this.playback.stale(this.activeEntity())) {
      this.waitForClipUrl();
      return;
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
    this.archivePlayback = undefined;
    if (this.selectedClip) void this.playArchive(this.selectedClip, this.session, refreshArchive);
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
    this.archivePlayback = undefined;
    this.cancelRecordingPreparation(true);
    this.newestRecordingMarker = undefined;
    this.cancelTalkPress();
    this.retryCount = 0;
    this.liveConnection = "connected";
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

  private observeClipTransition(): void {
    if (this.selectedClip) return;
    if (this.mode !== "last_recording" || this.recordingPreparationActive || this.suspended
      || !this.acceptsMediaEvent()) return;
    const transition = this.playback.transition(this.activeEntityId());
    if (transition === "restart") this.startMedia();
    if (transition === "wait") this.waitForClipUrl();
  }

  private waitForClipUrl(): void {
    this.playback.waitingForClipUrl = true;
    this.mediaStatus = "pending";
    this.statusAnnouncement = localize(this.hass, "viewer.loading_recording");
    this.lifecycle.scheduleTimeout(() => {
      this.playback.waitingForClipUrl = false;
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

  private renderDashboardPoster(entityId: string, url: string, feedback: boolean) {
    const hass = this.hass!;
    return this.dashboardPreview.render({
      hass, entityId, url: entityIsUnavailable(hass.states[entityId]) ? "" : url,
      feedback: feedback && !this.minimized,
      onLoad: image => {
        if (this.config && this.activePosterEntityId() === entityId) {
          this.applyAutoAspectRatio(aspectRatioFromMedia(image), "poster");
        }
      },
    });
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

    this.playback.finish("cancelled");
    const token = ++this.recordingRefreshToken;
    const allowUnchangedReady = options.allowUnchangedReady
      ?? (this.recordingVideoFailed && recordingUrlIsReady(entity));
    this.playback.waitingForClipUrl = false;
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
    const result = await this.playback.select(
      hass, entityId, option, !!options.requireNewEvent, allowUnchangedReady,
    );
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

  private cancelRecordingPreparation(resetAttempt = false): void {
    this.playback.waitingForClipUrl = false;
    this.recordingRefreshToken += 1;
    this.playback.finish("cancelled");
    this.recordingPreparationActive = false;
    if (!resetAttempt) return;
    this.recordingRefreshAttempted = false;
    this.recordingTranscodeFallbackAttempted = false;
    this.recordingVideoFailed = false;
    this.recordingFailureDetail = undefined;
  }

  private failRecordingPreparation(detailKey: TranslationKey): void {
    this.playback.finish("cancelled");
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

  private clearControlsLayout(): void {
    const frame = this.renderRoot?.querySelector<HTMLElement>(".media-frame");
    for (const key of ["center", "room", "next-row"]) frame?.style.removeProperty("--controls-" + key);
  }

  private handleControlsLayout = (event: CustomEvent<null | {
    room: number; next: number;
  }>): void => {
    const adapter = this.renderRoot.querySelector("ring-view-native-camera-adapter");
    if (this.inline || !adapter || event.currentTarget !== adapter || !this.acceptsMediaEvent(event)) return;
    if (!event.detail) return this.clearControlsLayout();
    const frame = adapter.parentElement!;
    const { room, next } = event.detail;
    // Keep the overview and reset button clear on zoomed phones.
    const wrap = room < 114;
    frame.style.setProperty("--controls-center", (wrap ? next + 14 : 22) + "px");
    frame.style.setProperty("--controls-room", wrap ? "calc(100% - 16px)" : room + "px");
    frame.style.setProperty("--controls-next-row", next + "px");
  };

  private handleNativeInfo = (event: CustomEvent<boolean>): void => {
    if (!this.inline && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.nativeInfoAvailable = event.detail;
    }
  };

  private showStreamInfo = (): void => {
    this.renderRoot.querySelector("ring-view-native-camera-adapter")?.showStreamInfo();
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

  private handleNativeConnection = (event: CustomEvent<NativeConnection>): void => {
    if (this.mode === "live" && this.acceptsMediaEvent(event)
      && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.setLiveConnection(event.detail);
    }
  };

  private handleNativeRestart = (event: CustomEvent<boolean>): void => {
    if (this.mode === "live" && this.mediaStatus === "ready" && this.acceptsMediaEvent(event)
      && event.currentTarget === this.renderRoot.querySelector("ring-view-native-camera-adapter")) {
      this.nativeRestarting = event.detail;
      if (event.detail && this.doorWaitingForLiveVideo()) this.door.cancelHold();
    }
  };

  private handleMediaReady = (event?: Event): void => {
    if (!this.acceptsMediaEvent(event)) return;
    this.recovery.clear();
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
    if (this.selectedClip) return this.failMedia();
    const mqtt = this.hass && isRingMqttEventSelect(this.hass, this.activeEntityId());
    const video = event?.currentTarget;
    // A transient startup failure otherwise loses the timeline and makes PiP
    // depend on HA's MJPEG canvas. Never restart an already playing recording.
    const retryRingStartup = this.hass?.entities?.[this.activeEntityId()]?.platform === "ring"
      && this.activeEntityId().startsWith("camera.")
      && this.mediaStatus === "pending"
      && video instanceof HTMLVideoElement
      && !this.playback.started.has(video)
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
      || this.playback.started.has(video)
      || !this.isCurrentRecording(video, session)
    ) {
      return;
    }

    this.enforceNormalRecordingRate(video);
    this.playback.started.add(video);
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
    if (this.historyPlayback) return;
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
    this.recovery.clear();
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
    this.liveConnection = this.hass?.connection?.connected === false ? "disconnected" : "connected";
    this.waitForLiveResume();
  };

  private waitForLiveResume(): void {
    this.door.cancelHold();
    this.cancelTalkPress();
    this.recovery.clear();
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
    if (this.recovery.waitingForCamera) return;
    this.door.cancelHold();
    this.pip.reset();
    if (!this.open) return;
    this.waitForLiveResume();
    this.recovery.wait(true);
    this.statusAnnouncement = localize(this.hass, "viewer.badge_reconnecting");
  }

  private prepareAutomaticLiveResume(): void {
    this.waitForLiveResume();
    this.recovery.wait();
    if (this.mediaUnavailable()) this.waitForCamera();
    this.recovery.tryResume();
  }

  private resumeLive = (): void => {
    if (!this.open || this.mode !== "live" || this.mediaStatus !== "awaiting-resume") return;
    if (this.inline) this.claimInlineLive(true);
    this.recovery.clear();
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
    if (this.selectedClip && this.mode === "last_recording" && this.mediaStatus === "pending"
      && this.retryCount === 0 && this.open && !this.suspended && !this.browsing) {
      this.retryCount++;
      this.archivePlayback = undefined;
      this.session = this.lifecycle.next();
      this.lifecycle.scheduleTimeout(() => this.startMedia(), 600);
      return;
    }
    this.door.cancelHold();
    this.cancelTalkPress();
    // The failed player is being removed, including its message expiry
    // timer. A native retry never sends ring-webrtc-status to clear it.
    // The recovery badge or the final Retry panel now owns stream errors.
    this.clearViewerFeedback("session");
    if (this.recovery.attempting) {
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
        : localize(this.hass, this.historyPlayback ? "history.playback_failed" : "viewer.recording_unavailable");
  }

  private scheduleLiveReconnect(delay: number): void {
    this.lifecycle.dispose();
    this.session = this.lifecycle.current();
    this.mediaStatus = "retrying";
    this.statusAnnouncement = localize(this.hass, "viewer.retrying_live");
    this.lifecycle.scheduleTimeout(() => this.startMedia(), delay);
  }

  private retry = (): void => {
    this.recovery.clear();
    this.resetMediaAttempt();
    this.startMedia(!!this.selectedClip && !this.historyPlayback);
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

  private mediaUnavailable() {
    return !this.selectedClip && entityIsUnavailable(this.activeEntity());
  }

  private activeEntityId(): string {
    if (this.selectedClip) return this.historyPlayback?.path.find(item => item.camera)?.camera
      || this.config!.history_camera || this.config!.live_entity || this.config!.snapshot_entity || "";
    return this.mode === "live"
      ? this.config!.live_entity || this.config!.snapshot_entity || ""
      : this.config!.recording_entity;
  }

  private activePosterEntityId(): string {
    if (this.selectedClip) return this.activeEntityId();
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

  private expand = (): void => this.requestExpanded(false);

  private requestExpanded(openHistory: boolean): void {
    if (!this.inline || !this.config) return;
    this.dispatchEvent(
      new CustomEvent("ring-view-expand", {
        detail: { mode: this.mode, ...(this.selectedClip ? { archiveClip: this.selectedClip } : {}), ringingUntil: this.ringingUntil, ...(openHistory ? { openHistory } : {}) },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.browsing || this.historyPlayback) {
      // Capture Escape before ha-dialog consumes it and closes the entire viewer.
      const history = this.renderRoot.querySelector<RecordingHistory>("ring-view-history");
      if (event.defaultPrevented || history?.menuActive(event)) return;
      if (event.key === "Tab" && !history?.nativeDialog) history?.cycleFocus(event);
      if (event.key === "Escape" && !document.fullscreenElement) {
        event.preventDefault();
        event.stopPropagation();
        history?.back();
      }
      return;
    }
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
    while (activeElement?.shadowRoot?.activeElement && !focusable.includes(activeElement as HTMLElement)) {
      activeElement = activeElement.shadowRoot.activeElement;
    }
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
    const selector = 'button:not([disabled]), ha-icon-button:not([disabled]), [href], video[controls], [tabindex]:not([tabindex="-1"])';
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
    this.door.cancelHold();
    this.cancelTalkPress();
  };

  private handlePageHide = (): void => {
    this.pageUnloading = true;
    this.pip.reset();
    this.cancelRecordingPreparation(true);
    this.resetVisitorActions();
    this.snapshots.reset();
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
      this.door.cancelHold();
      this.cancelTalkPress();
    }
    if (this.pip.active) return;
    if (this.recovery.waiting) {
      this.recovery.tryResume();
      return;
    }
    if (document.hidden && this.recovery.attempting) {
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
      this.door.cancelHold();
      this.cancelTalkPress();
    }
    const active = (visible || this.pip.active) && !this.pageUnloading;
    if (active === this.inlineActive) return;
    this.inlineActive = active;
    this.watchLatest();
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
    this.recovery.clear();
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
    const until = ringExpiry(entityId, before, after);
    if (until) this.setRingingUntil(until);
  }

  private setRingingUntil(until?: number): void {
    this.ringingUntil = this.ringAlert.schedule(until);
    if (this.ringing && this.ringingUntil) this.invalidateView();
    this.ringing = !!this.ringingUntil;
    if (!this.ringing) this.syncUrl();
  }

  private syncUrl(): void {
    if (this.inline || this.minimized || !this.open || !this.config || !this.returnUrl) return;
    if (this.historyPlayback || stillOnly(this.config)) return;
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
    this.historyPlayback = undefined;
    this.selectedClip = undefined;
    this.clearLiveConfirmation();
    if (this.minimized) notifyManager = false;
    this.open = false;
    this.browsing = false;
    this.setMinimized(false);
    this.pip.reset();
    this.recovery.clear();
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
    this.snapshots.reset();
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
    this.playback.resetClip(true);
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
    this.recovery.clear();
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
