import { capabilities, dashboardConfig } from "./utilities/camera-capabilities";
import { viewerInputsChanged } from "./utilities/viewer-inputs";
import { mdiBellRingOutline, mdiPictureInPictureBottomRightOutline } from "@mdi/js";
import { LitElement, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { customElement, property, state } from "lit/decorators.js";
import { DashboardPreview, previewIdentity } from "./media/dashboard-preview";
import { version } from "../package.json";
import samplePoster from "../demo/camera-preview.webp?inline";
import "./activity-time";
import { dashboardToolbarPosition, historyAction, previewActions } from "./dashboard-controls";
import {
  aspectRatioNumber,
  aspectRatioCss,
  CARD_NAME,
  CARD_TAG,
  CARD_TYPE,
  needsInlineViewer,
} from "./config";
import {
  RING_ALERT_DURATION_MS,
  minimizedViewer,
  showRingViewDialog,
  trackViewerCard,
  matchesCamera,
  notificationCards,
} from "./dialog-controller";
import { localize } from "./localize";
import {
  posterUrl,
  sizedPosterUrl,
  widthSizedPosterUrl,
} from "./media/poster-provider";
import { modeLabel } from "./mode-icon";
import { cardStyles } from "./styles";
import type { CameraMode, GridOptions, HomeAssistant, NormalizedConfig, CardInput } from "./types";
import { entityIsUnavailable, friendlyName } from "./utilities/entity-validation";
import { loadMode } from "./utilities/mode-storage";
import "./ring-view-dialog";
import type { RingViewDialog } from "./ring-view-dialog";
import {
  activityEntityId,
  isRecordingTimestamp,
  formatActivityTime,
  resolveActivityTimestamp,
} from "./utilities/activity-time";
import { RingAlert, ringExpiry } from "./utilities/doorbell";
import {
  aspectRatioFromMedia,
  aspectRatiosMatch,
  type MediaAspectRatioDetail,
} from "./utilities/media-aspect-ratio";
import {
  decodeRingViewUrl,
  currentUrl,
  notificationTarget,
  replaceCurrentUrl,
  removeRingViewUrl,
  rememberedViewer,
  viewerIdentity,
  ringViewUrlMatchesConfig,
} from "./utilities/dialog-url";
import {
  captureTimestamp,
  previewRecordingTime,
  type RecordingTime,
  recordingMediaMarker,
  selectPreviewEntityId,
} from "./utilities/preview-selection";
import { primary, resolveCard, selectable, sourcesChanged, stillOnly } from "./utilities/camera-resolver";
import { supportsStream } from "./utilities/entity-validation";

const PREVIEW_REFRESH_INTERVAL_MS = 10_000;
const PREVIEW_FALLBACK_WIDTH = 640;
const PREVIEW_FALLBACK_RATIO = 16 / 9;
const PREVIEW_RESIZE_THRESHOLD_PX = 16;

// HA can replace the preview card on every form change. Scope transient
// choices to this one editor dialog and never persist them in Lovelace.
interface EditorSession {
  config: NormalizedConfig;
  mode?: CameraMode;
  ringUntil?: number;
  ratio?: number;
}
const editorSessions = new WeakMap<Element, EditorSession>();

@customElement(CARD_TAG)
export class RingView extends LitElement {
  public static styles = cardStyles;

  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ reflect: true }) public layout?: string;
  @property({ type: Boolean }) public preview = false;
  @property({
    type: Boolean,
    reflect: true,
    attribute: "intrinsic-grid-height",
  })
  public intrinsicGridHeight = false;
  @state() private config?: NormalizedConfig;
  private readonly dashboardPreview = new DashboardPreview(this);
  @state() private editorPreviewFailed = false;
  @state() private editorMode?: CameraMode;
  @state() private editorExpanded = false;
  @state() private simulatedRingUntil?: number;
  private simulationTimer?: number;
  private editorFullscreenButton?: HTMLElement;
  @state() private lastPoster?: string;
  @state() private autoAspectRatio?: number;
  @state() private inlineAspectRatio?: number;
  @state() private ringAlertVisible = false;
  private lastFallbackPoster?: string;
  private previewScope?: string;
  private previewConnection?: HomeAssistant["connection"];
  private lastPreviewSize?: { width: number; height: number };
  private previewIntersecting = false;
  private previewVisible = false;
  private previewRequestId = 0;
  private previewRefreshTimer?: number;
  private previewResizeFrame?: number;
  private previewIntersectionObserver?: IntersectionObserver;
  private previewResizeObserver?: ResizeObserver;
  private readonly ringAlert = new RingAlert(() => this.updateRingAlert());
  private restoreViewerTimer?: number;
  private ringUntil?: number;
  private previewMarkersInitialized = false;
  private recordingMarker?: string;
  private recordingTime?: RecordingTime;
  private snapshotTimestamp?: number;
  private latestObservedPreviewSource?: "last_recording" | "snapshot";
  @state() private pictureViewer?: ReturnType<typeof minimizedViewer>;
  private inlinePausedForViewer = false;

  public static async getConfigElement(): Promise<HTMLElement> {
    await import("./ring-view-editor");
    return document.createElement("ring-view-editor");
  }

  public static getStubConfig(hass?: HomeAssistant): CardInput {
    const all = hass ? Object.keys(hass.states).filter(id => selectable(hass, id)) : [];
    const online = all.filter(id => !entityIsUnavailable(hass!.states[id]));
    const ids = online.length ? online : all;
    const streams = ids.filter(id => id.startsWith("camera.") && supportsStream(hass!.states[id]));
    const entity = streams.find(id => hass?.entities?.[id]?.platform === "ring")
      ?? ids.find(id => id.startsWith("select.")) ?? streams[0] ?? ids[0] ?? "camera.live_view";
    return { type: CARD_TYPE, entity, grid_options: { rows: "auto" } };
  }

  private input?: CardInput;

  public setConfig(config: CardInput): void {
    const next = resolveCard(config, this.hass, this.config);
    this.input = config;
    this.applyConfig(next);
  }

  private applyConfig(next: NormalizedConfig): void {
    this.intrinsicGridHeight = next.grid_options?.rows === "auto"
      || (next.grid_options?.rows === undefined && next.aspect_ratio === "auto");
    if (next.aspect_ratio !== this.config?.aspect_ratio) {
      this.autoAspectRatio = undefined;
    }
    if (
      next.aspect_ratio !== this.config?.aspect_ratio
      || next.recording_entity !== this.config?.recording_entity
      || next.live_entity !== this.config?.live_entity
    ) {
      this.inlineAspectRatio = undefined;
    }
    if (
      next.recording_entity !== this.config?.recording_entity
      || next.snapshot_entity !== this.config?.snapshot_entity
    ) {
      this.previewMarkersInitialized = false;
      this.recordingMarker = undefined;
      this.recordingTime = undefined;
      this.snapshotTimestamp = undefined;
      this.latestObservedPreviewSource = undefined;
    }
    if (next.doorbell_entity !== this.config?.doorbell_entity) {
      this.ringUntil = undefined;
      this.updateRingAlert();
    }
    this.config = next;
    this.refreshPicture();
  }

  public getCardSize(): number {
    return dashboardToolbarPosition(this.config) ? 4 : 3;
  }

  public getGridOptions(): GridOptions {
    const configured = this.config?.grid_options;
    const intrinsicRows = configured?.rows === "auto"
      || (configured?.rows === undefined && this.config?.aspect_ratio === "auto");
    const options: GridOptions = {
      ...configured,
      columns: configured?.columns === "full"
        ? "full"
        : Math.max(12, configured?.columns ?? 12),
      min_columns: 12,
      ...(configured?.max_columns !== undefined
        ? { max_columns: Math.max(12, configured.max_columns) }
        : {}),
    };
    if (intrinsicRows) {
      if (configured?.rows === undefined) delete options.rows;
      if (configured?.min_rows === undefined) delete options.min_rows;
      else options.min_rows = Math.max(3, configured.min_rows);
      if (configured?.max_rows !== undefined) {
        options.max_rows = Math.max(3, configured.max_rows);
      }
      return options;
    }
    options.rows = Math.max(
      3,
      typeof configured?.rows === "number" ? configured.rows : 3,
    );
    options.min_rows = Math.max(3, configured?.min_rows ?? 3);
    if (configured?.max_rows !== undefined) {
      options.max_rows = Math.max(3, configured.max_rows);
    }
    return options;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this.dataset.ringViewVersion = version;
    window.addEventListener("location-changed", this.onNavigation);
    window.addEventListener("popstate", this.onNavigation);
    document.addEventListener("viewer-closed", this.handleViewerClosed);
    document.addEventListener("ring-view-picture-changed", this.refreshPicture);
    this.refreshPicture();
    // A card detached during PiP can miss the final viewer-closed event.
    if (this.inlinePausedForViewer && this.config && !this.pictureViewer
      && !ringViewUrlMatchesConfig(decodeRingViewUrl(), this.config)) {
      this.inlinePausedForViewer = false;
    }
    this.updateRingAlert();
    void this.updateComplete.then(() => {
      if (!this.isConnected || this.isInCardPicker()) return;
      trackViewerCard(this, this.preview ? undefined : this.config);
      this.setupPreviewLifecycle();
      if (notificationTarget()) this.scheduleViewerRestore();
      // Home Assistant can detach and later reinsert the same card while
      // switching dashboard views. No Lit update is guaranteed on reconnect,
      // so restore the inline viewer here instead of waiting for the camera's
      // next entity-state update to call updated().
      this.initializeInlineViewer();
    });
  }

  public disconnectedCallback(): void {
    trackViewerCard(this);
    window.removeEventListener("location-changed", this.onNavigation);
    window.removeEventListener("popstate", this.onNavigation);
    document.removeEventListener("viewer-closed", this.handleViewerClosed);
    document.removeEventListener("ring-view-picture-changed", this.refreshPicture);
    this.teardownPreviewLifecycle();
    this.resetEditorPreview();
    this.ringAlert.cancel();
    if (this.restoreViewerTimer !== undefined) {
      window.clearTimeout(this.restoreViewerTimer);
      this.restoreViewerTimer = undefined;
    }
    super.disconnectedCallback();
  }

  private connectedToHa?: boolean;

  protected shouldUpdate(changed: PropertyValues<this>): boolean {
    if (this.dashboardPreview.needsRender) return true;
    for (const key of changed.keys()) {
      if (key !== "hass") return true;
    }
    if (!changed.has("hass") || !this.config) return false;
    if (!this.hass) return true;
    const previous = changed.get("hass") as HomeAssistant | undefined;
    if (!previous || this.connectedToHa !== this.hass.connection?.connected) return true;
    if (this.input && "entity" in this.input && sourcesChanged(previous, this.hass, this.input)) return true;
    return viewerInputsChanged(previous, this.hass, this.config);
  }

  protected willUpdate(changed: PropertyValues<this>): void {
    this.connectedToHa = this.hass?.connection?.connected;
    if (!this.hass || !this.config) {
      this.previewScope = undefined;
      this.previewConnection = undefined;
      this.lastPoster = undefined;
      return;
    }
    if (this.input && "entity" in this.input && changed.has("hass")) {
      const prior = changed.get("hass") as HomeAssistant | undefined;
      if (!prior || sourcesChanged(prior, this.hass, this.input)) {
        const next = resolveCard(this.input, this.hass, this.config);
        if (JSON.stringify(this.config) !== JSON.stringify(next)) this.applyConfig(next);
      }
    }
    this.observePreviewMedia();
    if (changed.has("preview") && !this.preview) this.resetEditorPreview();
    if (!this.preview && changed.has("hass")) {
      this.detectDoorbellEvent(changed.get("hass") as HomeAssistant | undefined);
    }
    if (this.isInCardPicker()) return;
    const editor = this.editorDialog();
    const previous = editor ? editorSessions.get(editor) : undefined;
    const sameCamera = previous && primary(previous.config) === primary(this.config)
      && previous.config.recording_entity === this.config.recording_entity
      && previous.config.live_entity === this.config.live_entity
      && previous.config.snapshot_entity === this.config.snapshot_entity;
    if (editor && previous?.config !== this.config) {
      if (sameCamera) this.restoreEditorPreview(previous, this.config);
      else {
        this.resetEditorPreview();
        this.previewLiveActions(false);
      }
    }
    const entityId = this.previewEntityId();
    // In the editor only request HA's still endpoint. Never use a stream
    // URL or keep the previous camera visible while the next URL is signed.
    const entity = this.hass.states[entityId];
    const fallbackPoster = entityId.startsWith("image.") ? posterUrl(this.hass, entity, entityId)
      : editor
      ? (entityId.startsWith("camera.") && !entityIsUnavailable(entity) ? undefined : samplePoster)
      : posterUrl(this.hass, entity, entityId);
    const scope = previewIdentity(this.hass, entityId);
    const entityChanged = scope !== this.previewScope || this.previewConnection !== this.hass.connection;
    const posterChanged = fallbackPoster !== this.lastFallbackPoster;
    if (entityChanged || posterChanged || this.connectedToHa === false || (!editor && entityIsUnavailable(entity))) {
      this.previewScope = scope;
      this.previewConnection = this.hass.connection;
      this.editorPreviewFailed = false;
      this.lastFallbackPoster = fallbackPoster;
      this.lastPoster = fallbackPoster;
      this.lastPreviewSize = undefined;
      this.previewRequestId += 1;
      // Keep the frame geometry until its replacement has decoded.
      if (entityChanged) this.autoAspectRatio = sameCamera ? previous.ratio : undefined;
    }
    if (editor) editorSessions.set(editor, {
      config: this.config, mode: this.editorMode, ringUntil: this.simulatedRingUntil,
      ratio: this.autoAspectRatio,
    });
  }

  protected updated(changed: PropertyValues<this>): void {
    if (!this.isConnected) return;
    const props = changed as unknown as Map<PropertyKey, unknown>;
    const configChanged = props.has("config");
    const hassPresenceChanged = changed.has("hass") && !!changed.get("hass") !== !!this.hass;
    if ((configChanged || changed.has("preview") || hassPresenceChanged) && !this.isInCardPicker()) {
      trackViewerCard(this, this.preview ? undefined : this.config);
      this.teardownPreviewLifecycle();
      this.setupPreviewLifecycle();
    }
    if (this.editorDialog() && !this.isInCardPicker()) {
      if (props.has("editorExpanded")) this.updatePreviewVisibility();
      // Tab changes and recovery from an unavailable state do not
      // necessarily change the card config or its measured dimensions.
      if (this.previewVisible && (!this.lastPreviewSize || props.has("editorExpanded"))) {
        void this.refreshPreview(false);
      }
    } else if (
      !this.isInCardPicker() &&
      this.config && !needsInlineViewer(this.config) &&
      (changed.has("hass") || configChanged) &&
      this.previewVisible
    ) {
      void this.refreshPreview(true);
    }
    if (!this.isInCardPicker() && this.hass && this.config) {
      this.scheduleViewerRestore();
    }
    if (configChanged && this.config?.aspect_ratio === "auto") {
      this.readPreviewAspectRatio();
    }
    if (
      !this.isInCardPicker()
      && !this.preview
      && this.config && needsInlineViewer(this.config)
    ) {
      this.initializeInlineViewer();
    }
  }

  protected render() {
    if (!this.hass || !this.config) {
      this.dashboardPreview.reset();
      return nothing;
    }
    // Keep an empty assignment inert while waiting for the registry or a source override.
    if (stillOnly(this.config) && !this.config.snapshot_entity) {
      this.dashboardPreview.reset();
      return html`<ha-card><ha-alert alert-type="warning" role="status">
        ${localize(this.hass, "config.no_sources")}
      </ha-alert></ha-card>`;
    }
    const previewId = this.previewEntityId();
    const previewEntity = this.hass.states[previewId];
    const name =
      this.config.name ||
      friendlyName(
        this.hass.states[primary(this.config)],
        localize(this.hass, "common.camera"),
      );
    const editor = !!this.editorDialog() && !this.isInCardPicker();
    const openingMode = this.preview
      ? this.editorMode ?? loadMode(this.config)
      : this.ringAlertVisible && this.config.live_entity ? "live" : loadMode(this.config);
    const pickerPreview = this.isInCardPicker();
    const safePreview = pickerPreview || this.preview;
    const interactive = needsInlineViewer(this.config);
    const unavailable = !pickerPreview && !editor && !!previewId && entityIsUnavailable(previewEntity);
    const aspectRatio = interactive && !pickerPreview
      ? this.inlineAspectRatio ?? (safePreview ? this.autoAspectRatio : undefined)
      : this.autoAspectRatio;
    const style = {
      "--ring-view-aspect-ratio": aspectRatioCss(
        this.config.aspect_ratio,
        aspectRatio,
      ),
      "--ring-view-fit-mode": this.config.fit_mode,
    };

    const toolbar = pickerPreview ? nothing : dashboardToolbarPosition(this.config) ?? nothing;
    const minimized = !safePreview && this.pictureViewer;
    const returnLabel = localize(this.hass, "viewer.pip_return");
    const returnIcon = html`<svg viewBox="0 0 24 24" aria-hidden="true">
      <path d=${mdiPictureInPictureBottomRightOutline}></path>
    </svg>`;
    if (safePreview || interactive || !previewId) this.dashboardPreview.reset();
    if (interactive && !safePreview) {
      return html`
        <ha-card class="interactive">
          <div class="inline-shell" data-toolbar=${toolbar} style=${styleMap(style)}>
            <ring-view-dialog
              inline
              .hass=${this.hass}
              .dashboardPoster=${this.config.preview_source === "default" ? undefined : previewId}
              @ring-view-expand=${this.openExpandedViewer}
              @ring-view-media-aspect-ratio=${this.handleInlineAspectRatio}
            ></ring-view-dialog>
            ${minimized ? html`
              <button type="button" class="picture-return" @click=${() => {
                if (minimized.returnPicture() === "live") this.initializeInlineViewer("live");
              }}>
                ${returnIcon} <span>${returnLabel}</span>
              </button>` : nothing}
          </div>
        </ha-card>
      `;
    }

    const previewInteractive = !safePreview;
    const activityId = (editor && this.lastPoster === samplePoster)
      || (this.preview && (editor || interactive) && openingMode === "live")
      ? undefined : activityEntityId(this.hass, this.config);
    const activityAt = activityId
      ? resolveActivityTimestamp(this.hass, activityId)
      : undefined;
    const activity = activityAt === undefined
      ? undefined
      : formatActivityTime(this.hass, activityAt, Date.now(), Boolean(activityId && isRecordingTimestamp(this.hass, activityId)));
    const previewLabel = previewInteractive && stillOnly(this.config)
      ? localize(this.hass, "card.open_named_image", { name })
      : previewInteractive
      ? localize(this.hass, "card.open_viewer", {
          name,
          mode: modeLabel(openingMode, this.hass),
        })
      : localize(this.hass, "card.preview_alt", { name });
    const accessiblePreviewLabel = activity
      ? `${previewLabel}. ${activity.accessible}.`
      : previewLabel;
    return html`
      <ha-card class=${safePreview ? "safe-preview" : nothing}>
        <div
          class="preview"
          data-toolbar=${editor || this.preview ? toolbar : nothing}
          style=${styleMap(style)}
          role=${editor ? "group" : previewInteractive ? "button" : "img"}
          tabindex=${previewInteractive ? "0" : nothing}
          aria-label=${minimized ? returnLabel : accessiblePreviewLabel}
          title=${minimized ? returnLabel : previewInteractive
            ? localize(
                this.hass,
                stillOnly(this.config) ? "card.open_image" : openingMode === "live" ? "card.open_live" : "card.open_recording",
              )
            : nothing}
          @click=${previewInteractive ? this.openViewer : undefined}
          @keydown=${previewInteractive ? this.handleKeyDown : undefined}
        >
          ${!safePreview && previewId
            ? this.dashboardPreview.render({
                hass: this.hass, entityId: previewId, url: unavailable ? "" : this.lastPoster ?? "",
                feedback: true, onLoad: this.previewLoaded,
              })
            : safePreview && !unavailable && !this.editorPreviewFailed ? html`
                <img
                  data-entity-id=${previewId}
                  src=${pickerPreview ? samplePoster : (this.lastPoster ?? nothing)}
                  alt=${localize(this.hass, "card.preview_alt", { name })}
                  @load=${this.handlePreviewLoad}
                  @error=${this.handlePreviewError}
                />
              `
            : html`<div class="placeholder">
                ${localize(this.hass, !previewId && this.config.recording_entity
                  ? "viewer.play_recording" : "card.preview_unavailable")}
              </div>`}
          ${editor || (this.preview && !pickerPreview && this.config.dashboard_controls)
            ? html`<ring-view-preview-controls ?inline=${!this.editorExpanded}
                ?inert=${!editor} aria-hidden=${editor ? nothing : "true"}
                .hass=${this.hass} .config=${this.config} .mode=${openingMode}
                .cameraName=${name} .poster=${editor ? this.lastPoster : undefined}
                .posterError=${editor ? this.editorPosterError : undefined}
                .expanded=${this.editorExpanded} .ringingUntil=${this.simulatedRingUntil}
                .select=${editor ? this.selectEditorMode : undefined}
                .toggleViewer=${editor ? this.toggleEditorViewer : undefined}
                .activityId=${activity ? activityId : undefined}
              ></ring-view-preview-controls>`
            : this.config.show_name || activity
            ? html`
                <div class="header-copy"><div class="camera-identity">
                  ${this.config.show_name
                    ? html`<div class="name">${name}</div>`
                    : nothing}
                  ${activity
                    ? html`
                        <ring-view-activity-time dashboard
                          aria-hidden="true"
                          .hass=${this.hass}
                          .entityId=${activityId}
                          @ring-view-activity-tick=${this.refreshActivityLabel}
                        ></ring-view-activity-time>
                      `
                    : nothing}
                </div></div>
              `
            : nothing}
          ${minimized ? html`<span class="picture-badge">${returnIcon}</span>` : nothing}
          ${!safePreview && this.ringAlertVisible
            ? html`<div class="ring-alert" role="status">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d=${mdiBellRingOutline}></path>
                </svg>
                <span>${localize(this.hass, "ring.alert")}</span>
              </div>`
            : nothing}
        </div>
        ${!safePreview && !minimized && capabilities(this.hass, this.config).history
          ? historyAction(this.hass, true, this.openArchive) : nothing}
      </ha-card>
      ${editor ? html`<div class="preview-tools">
        <ha-button appearance="plain" @click=${this.simulateRing}>
          <ha-icon slot="start" icon="mdi:bell-ring-outline"></ha-icon>
          ${localize(this.hass, "editor.simulate_ring")}
        </ha-button>
        <ha-button appearance="plain" @click=${this.toggleEditorViewer}>
          <ha-icon slot="start" icon="mdi:fullscreen"></ha-icon>
          ${localize(this.hass, "editor.preview_fullscreen")}
        </ha-button>
      </div>` : nothing}
    `;
  }

  // Local to the HA card editor. Do not write to the real viewer's storage,
  // navigation history, doorbell state or Home Assistant.
  private previewLiveActions(expanded: boolean, previous?: NormalizedConfig) {
    const next = previewActions(this.hass!, this.config!, expanded);
    const before = previous && previewActions(this.hass!, previous, expanded);
    if ((next.talk && !before?.talk) || (next.snapshot && !before?.snapshot)
      || (next.liveDoor && !before?.liveDoor)
      || (previous && previous.show_action_button_labels !== this.config!.show_action_button_labels
        && (next.talk || next.liveDoor))) {
      this.editorMode = "live";
    }
  }

  private restoreEditorPreview(session: EditorSession, next: NormalizedConfig) {
    const previous = session.config;
    this.editorMode = session.mode;
    if (previous.dashboard_autoplay !== next.dashboard_autoplay || previous.opening_view !== next.opening_view
      || previous.preview_source !== next.preview_source) {
      this.editorMode = undefined;
    } else {
      this.previewLiveActions(this.editorExpanded, previous);
    }
    if (session.ringUntil && session.ringUntil > Date.now()) this.showSimulatedRing(session.ringUntil);
  }

  private selectEditorMode = (mode: CameraMode) => {
    this.editorMode = mode;
  };

  private toggleEditorViewer = (event?: Event) => {
    this.editorExpanded = !this.editorExpanded;
    if (this.editorExpanded) {
      if (!this.config?.dashboard_controls && !this.editorMode) this.previewLiveActions(true);
      // The toolbar button is recreated when the inline preview returns.
      const trigger = event?.currentTarget;
      this.editorFullscreenButton = trigger instanceof HTMLElement && trigger.localName === "ha-button"
        ? trigger : undefined;
      return;
    }
    void this.updateComplete.then(() => {
      const control = this.renderRoot.querySelector("ring-view-preview-controls");
      const trigger = this.editorFullscreenButton ?? control?.shadowRoot?.querySelector<HTMLElement>(".expand");
      trigger?.focus({ preventScroll: true });
      this.editorFullscreenButton = undefined;
    });
  };

  private simulateRing = () => this.showSimulatedRing(Date.now() + RING_ALERT_DURATION_MS);

  private showSimulatedRing(until: number) {
    window.clearTimeout(this.simulationTimer);
    this.simulatedRingUntil = until;
    this.simulationTimer = window.setTimeout(() => {
      this.simulatedRingUntil = undefined;
      this.simulationTimer = undefined;
    }, Math.max(0, until - Date.now()));
  }

  private resetEditorPreview() {
    window.clearTimeout(this.simulationTimer);
    this.simulationTimer = undefined;
    this.simulatedRingUntil = undefined;
    this.editorExpanded = false;
    this.editorFullscreenButton = undefined;
    this.editorMode = undefined;
  }

  private previewEntityId(): string {
    const config = this.config!;
    const start = this.preview ? this.editorMode
      ?? (config.dashboard_autoplay ? loadMode(config) : undefined) : undefined;
    return selectPreviewEntityId(
      this.hass!,
      start ? { ...config, preview_source: "default" } : config,
      start ?? loadMode(config),
      this.latestObservedPreviewSource,
      this.recordingTime,
    );
  }

  private refreshActivityLabel = (): void => {
    this.requestUpdate();
  };

  private observePreviewMedia(): void {
    this.recordingTime = previewRecordingTime(this.hass!, this.config!, this.recordingTime);
    const recording = this.hass?.states[this.config!.recording_entity];
    const recordingMarker = entityIsUnavailable(recording) ? undefined : recordingMediaMarker(recording);
    const snapshotTimestamp = captureTimestamp(
      this.config!.snapshot_entity
        ? this.hass?.states[this.config!.snapshot_entity]
        : undefined,
    );
    if (!this.previewMarkersInitialized) {
      this.previewMarkersInitialized = true;
      this.recordingMarker = recordingMarker;
      this.snapshotTimestamp = snapshotTimestamp;
      return;
    }

    const recordingChanged =
      recordingMarker !== undefined && recordingMarker !== this.recordingMarker;
    const snapshotChanged =
      snapshotTimestamp !== undefined && snapshotTimestamp !== this.snapshotTimestamp;
    if (recordingChanged !== snapshotChanged) {
      this.latestObservedPreviewSource = recordingChanged
        ? "last_recording"
        : "snapshot";
    } else if (recordingChanged) {
      this.latestObservedPreviewSource = undefined;
    }
    // A temporary outage must not turn the same restored clip into a new one.
    if (recordingMarker !== undefined) this.recordingMarker = recordingMarker;
    if (snapshotTimestamp !== undefined) this.snapshotTimestamp = snapshotTimestamp;
  }

  private refreshPicture = (): void => {
    this.pictureViewer = this.config && minimizedViewer(this.config);
    if (this.pictureViewer && this.config && needsInlineViewer(this.config)) {
      this.inlinePausedForViewer = true;
      this.renderRoot?.querySelector<RingViewDialog>("ring-view-dialog[inline]")?.stopInline();
    }
  };

  private openArchive = (): void => {
    if (!this.config || this.preview || this.isInCardPicker() || minimizedViewer(this.config)) return;
    const opener = this.renderRoot.querySelector<HTMLElement>(".history") ?? this;
    showRingViewDialog(opener, {
      config: this.config, mode: loadMode(this.config), opener, openHistory: true,
      ringingUntil: this.ringUntil,
    });
  };

  private openViewer = (): void => {
    if (this.preview || this.isInCardPicker()) return;
    const minimized = this.config && minimizedViewer(this.config);
    if (minimized && minimized.returnPicture() !== "live") return;
    // Timers may be throttled while the app is hidden; never open Live for an
    // expired ring just because its timeout has not run yet.
    this.updateRingAlert();
    const trigger = this.renderRoot.querySelector<HTMLElement>(".preview") ?? undefined;
    showRingViewDialog(trigger ?? this, {
      config: this.config!,
      mode: (minimized || this.ringAlertVisible) && this.config?.live_entity ? "live" : loadMode(this.config!),
      opener: trigger,
      ringingUntil: this.ringAlertVisible
        ? this.ringUntil
        : undefined,
    });
  };

  private initializeInlineViewer(start?: "live"): void {
    if (!this.hass || !this.config || this.inlinePausedForViewer || minimizedViewer(this.config)) return;
    const viewer = this.renderRoot.querySelector<RingViewDialog>(
      "ring-view-dialog[inline]",
    );
    if (!viewer) return;
    viewer.hass = this.hass;
    const mode = start ?? loadMode(this.config);
    viewer.showInline({
      config: dashboardConfig(this.hass, this.config),
      mode,
      start: start ?? (this.config.dashboard_autoplay ? mode : "on_demand"),
      aspectRatio: this.inlineAspectRatio,
      ringingUntil: this.ringAlertVisible
        ? this.ringUntil
        : undefined,
    });
    viewer.setInlineVisible(this.previewVisible);
  }

  private openExpandedViewer = (
    event: CustomEvent<{ mode: "last_recording" | "live"; ringingUntil?: number; openHistory?: boolean; archiveClip?: import("./media/history").Recording }>,
  ): void => {
    if (!this.config) return;
    event.stopPropagation();
    const viewer = event.currentTarget as RingViewDialog;
    viewer.stopInline();
    this.inlinePausedForViewer = true;
    showRingViewDialog(viewer, {
      config: this.config,
      mode: event.detail.mode,
      openHistory: event.detail.openHistory,
      archiveClip: event.detail.archiveClip,
      opener: viewer,
      ringingUntil: event.detail.ringingUntil,
    });
  };

  private handleViewerClosed = (): void => {
    if (!this.inlinePausedForViewer) return;
    this.inlinePausedForViewer = false;
    void this.updateComplete.then(() => this.initializeInlineViewer());
  };

  // A Companion link can change the route without remounting this card or
  // changing any HA states. The performance filter deliberately skips those updates.
  private onNavigation = (): void => {
    window.clearTimeout(this.restoreViewerTimer);
    this.restoreViewerTimer = undefined;
    if (notificationTarget()) this.scheduleViewerRestore();
  };

  private scheduleViewerRestore(): void {
    if (this.preview || this.restoreViewerTimer !== undefined || !this.config
      || this.isInCardPicker() || minimizedViewer(this.config)) return;
    const target = notificationTarget();
    if (target ? !matchesCamera(this.config, target.camera)
      : !ringViewUrlMatchesConfig(decodeRingViewUrl(), this.config)) return;

    // Allow sibling cards to mount before consuming an external link. Recheck
    // both the route and the mounted set after the asynchronous layout pass.
    const url = currentUrl();
    this.restoreViewerTimer = window.setTimeout(() => {
      this.restoreViewerTimer = undefined;
      if (this.preview || !this.isConnected || !this.hass || !this.config || currentUrl() !== url) return;
      const restore = decodeRingViewUrl();
      if (target) {
        const matches = notificationCards(target.camera);
        if (!matches.includes(this.config)) return;
        if (matches.length !== 1) {
          replaceCurrentUrl(removeRingViewUrl(url), null);
          return;
        }
        // A primary camera may still be waiting for registry data. Never
        // substitute a live stream for an unavailable recording or a still.
        if (target.mode === "live" ? !this.config.live_entity : !this.config.recording_entity) return;
      } else {
        if (!ringViewUrlMatchesConfig(restore, this.config)) return;
        const owner = restore.cardId === undefined ? undefined : rememberedViewer(restore.cardId);
        if (owner !== undefined && owner !== viewerIdentity(this.config)) return;
      }
      const mode = target?.mode ?? restore?.mode;
      if (!mode) return;
      const trigger = this.renderRoot.querySelector<HTMLElement>(".preview") ?? undefined;
      if (needsInlineViewer(this.config)) {
        this.renderRoot
          .querySelector<RingViewDialog>("ring-view-dialog[inline]")
          ?.stopInline();
        this.inlinePausedForViewer = true;
      }
      showRingViewDialog(trigger ?? this, {
        config: this.config,
        mode,
        notificationCamera: target?.camera,
        opener: trigger,
        restored: true,
        cardId: restore?.cardId,
        ringingUntil:
          restore?.ringingUntil !== undefined && restore.ringingUntil > Date.now()
            ? restore.ringingUntil
            : undefined,
      });
    }, target ? 120 : 0);
  }

  private detectDoorbellEvent(previous?: HomeAssistant): void {
    const entityId = this.config?.doorbell_entity;
    if (!entityId || !this.hass) return;
    const before = previous?.states[entityId];
    const after = this.hass.states[entityId];
    const until = ringExpiry(entityId, before, after);
    if (!until) return;
    this.ringUntil = until;
    this.updateRingAlert();
  }

  private updateRingAlert(): void {
    this.ringUntil = this.ringAlert.schedule(this.ringUntil, this.isConnected);
    this.ringAlertVisible = !!this.ringUntil;
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    this.openViewer();
  };

  private editorPosterError = (event: Event): void => {
    const image = event.currentTarget as HTMLImageElement;
    if (this.editorDialog() && !this.isInCardPicker() && image.getAttribute("src") === this.lastPoster) {
      this.lastPoster = samplePoster;
    }
  };

  private handlePreviewError = (event: Event): void => {
    if (this.editorDialog() && !this.isInCardPicker()) this.editorPosterError(event);
    else this.editorPreviewFailed = true;
  };

  private handlePreviewLoad = (event: Event): void => {
    if (event.currentTarget instanceof HTMLImageElement) this.previewLoaded(event.currentTarget);
  };

  private previewLoaded = (image: HTMLImageElement): void => {
    if (image.dataset.entityId === this.previewEntityId()) this.applyAutoAspectRatio(aspectRatioFromMedia(image));
  };

  private handleInlineAspectRatio = (
    event: CustomEvent<MediaAspectRatioDetail>,
  ): void => {
    const { aspectRatio } = event.detail;
    if (
      this.config?.aspect_ratio !== "auto"
      || event.currentTarget !== this.renderRoot.querySelector("ring-view-dialog[inline]")
      || aspectRatio === undefined
      || aspectRatiosMatch(this.inlineAspectRatio, aspectRatio)
    ) {
      return;
    }
    this.inlineAspectRatio = aspectRatio;
  };

  private readPreviewAspectRatio(): void {
    const image = this.renderRoot.querySelector<HTMLImageElement>(".preview > img");
    if (image?.complete) this.applyAutoAspectRatio(aspectRatioFromMedia(image));
  }

  private applyAutoAspectRatio(aspectRatio?: number): void {
    if (
      this.config?.aspect_ratio !== "auto"
      || aspectRatiosMatch(this.autoAspectRatio, aspectRatio)
    ) {
      return;
    }
    this.autoAspectRatio = aspectRatio;
  }

  private setupPreviewLifecycle(): void {
    // The catalog must never fetch a household camera image.
    if (this.isInCardPicker()) return;
    if (this.previewIntersectionObserver || this.previewResizeObserver) return;
    const preview = this.renderRoot.querySelector<HTMLElement>(
      ".preview, .inline-shell",
    );
    if (!preview) return;

    if (typeof IntersectionObserver === "undefined") {
      this.previewIntersecting = true;
    } else {
      this.previewIntersectionObserver = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        this.previewIntersecting = entry.isIntersecting || entry.intersectionRatio > 0;
        this.updatePreviewVisibility();
      });
      this.previewIntersectionObserver.observe(preview);
    }

    if (typeof ResizeObserver !== "undefined") {
      this.previewResizeObserver = new ResizeObserver(() => {
        if (!this.previewVisible || this.previewResizeFrame !== undefined) return;
        this.previewResizeFrame = window.requestAnimationFrame(() => {
          this.previewResizeFrame = undefined;
          void this.refreshPreview(false);
        });
      });
      this.previewResizeObserver.observe(preview);
    }

    document.addEventListener("visibilitychange", this.handleDocumentVisibility);
    this.updatePreviewVisibility();
  }

  private teardownPreviewLifecycle(): void {
    this.renderRoot
      .querySelector<RingViewDialog>("ring-view-dialog[inline]")
      ?.setInlineVisible(false);
    this.previewIntersectionObserver?.disconnect();
    this.previewResizeObserver?.disconnect();
    this.previewIntersectionObserver = undefined;
    this.previewResizeObserver = undefined;
    document.removeEventListener("visibilitychange", this.handleDocumentVisibility);
    this.stopPreviewRefreshTimer();
    if (this.previewResizeFrame !== undefined) {
      window.cancelAnimationFrame(this.previewResizeFrame);
      this.previewResizeFrame = undefined;
    }
    this.previewVisible = false;
    this.previewIntersecting = false;
    this.previewRequestId += 1;
  }

  private handleDocumentVisibility = (): void => {
    this.updatePreviewVisibility();
  };

  private updatePreviewVisibility(): void {
    if (this.isInCardPicker()) return;
    const visible = (this.previewIntersecting || this.editorExpanded) && document.visibilityState !== "hidden";
    if (visible === this.previewVisible) return;
    this.previewVisible = visible;
    if (this.config && needsInlineViewer(this.config) && !this.preview) {
      this.stopPreviewRefreshTimer();
      this.renderRoot
        .querySelector<RingViewDialog>("ring-view-dialog[inline]")
        ?.setInlineVisible(visible);
      return;
    }
    if (visible) {
      this.dashboardPreview.retry();
      void this.refreshPreview(true);
      this.previewRefreshTimer = window.setInterval(() => {
        void this.refreshPreview(true);
      }, PREVIEW_REFRESH_INTERVAL_MS);
      return;
    }
    this.stopPreviewRefreshTimer();
    this.previewRequestId += 1;
  }

  private stopPreviewRefreshTimer(): void {
    if (this.previewRefreshTimer === undefined) return;
    window.clearInterval(this.previewRefreshTimer);
    this.previewRefreshTimer = undefined;
  }

  private async refreshPreview(force: boolean): Promise<void> {
    if (!this.isConnected || this.isInCardPicker() || !this.previewVisible || !this.hass || !this.config) return;
    const editor = this.editorDialog();
    if (editor && this.lastFallbackPoster === samplePoster) return;
    const preview = this.renderRoot.querySelector<HTMLElement>(".preview");
    if (!preview) return;

    const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
    const renderedWidth = preview.clientWidth || preview.getBoundingClientRect().width;
    const cssWidth = renderedWidth > 0 ? renderedWidth : PREVIEW_FALLBACK_WIDTH;
    const renderedHeight = preview.clientHeight || preview.getBoundingClientRect().height;
    const configuredRatio =
      aspectRatioNumber(this.config.aspect_ratio) ?? PREVIEW_FALLBACK_RATIO;
    const cssHeight = renderedHeight > 0 ? renderedHeight : cssWidth / configuredRatio;
    const width = Math.ceil((this.editorExpanded ? Math.max(cssWidth, window.innerWidth) : cssWidth) * pixelRatio);
    const height = Math.ceil(cssHeight * pixelRatio);
    if (
      !force &&
      this.lastPreviewSize &&
      Math.abs(width - this.lastPreviewSize.width) < PREVIEW_RESIZE_THRESHOLD_PX &&
      Math.abs(height - this.lastPreviewSize.height) < PREVIEW_RESIZE_THRESHOLD_PX
    ) {
      return;
    }
    this.lastPreviewSize = { width, height };

    const entityId = this.previewEntityId();
    if (!entityId.startsWith("camera.") || this.hass.connection?.connected === false
      || entityIsUnavailable(this.hass.states[entityId])) return;
    const hass = this.hass;
    const requestId = ++this.previewRequestId;
    let nextPoster: string;
    try {
      nextPoster = editor || this.config.aspect_ratio === "auto"
        ? await widthSizedPosterUrl(hass, entityId, width)
        : await sizedPosterUrl(hass, entityId, width, height);
    } catch {
      // The regular dashboard already has its entity_picture fallback.
      if (!editor) return;
      nextPoster = samplePoster;
    }
    if (
      requestId !== this.previewRequestId ||
      !this.isConnected ||
      !this.previewVisible ||
      this.isInCardPicker() ||
      this.editorDialog() !== editor ||
      this.previewEntityId() !== entityId
    ) return;
    this.lastPoster = nextPoster;
    this.editorPreviewFailed = false;
    this.dashboardPreview.retry();
  }

  /**
   * Home Assistant mounts picker previews inside `hui-card-picker`. Keep that
   * catalog surface representative without exposing a user's camera image.
   * The standard `preview` property is also used while editing dashboards, so
   * the ancestor check intentionally distinguishes the picker from edit mode.
   */
  private isInCardPicker(): boolean {
    return !!this.ancestor("hui-card-picker");
  }

  private editorDialog(): Element | undefined {
    return this.preview && this.isConnected ? this.ancestor("hui-dialog-edit-card") : undefined;
  }

  private ancestor(tag: string): Element | undefined {
    let node: Node | null = this.parentNode ?? this.getRootNode();
    while (node) {
      if (node instanceof Element && node.localName === tag) return node;
      node = node instanceof ShadowRoot ? node.host : node.parentNode;
    }
    return undefined;
  }
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: CARD_NAME,
    description: localize(undefined, "card.description"),
    preview: true,
    getEntitySuggestion: (
      hass: HomeAssistant,
      entityId: string,
    ): { config: CardInput } | null => {
      return selectable(hass, entityId) ? { config: { type: CARD_TYPE, entity: entityId } } : null;
    },
  });
}

declare global {
  interface HTMLElementTagNameMap {
    "ring-view": RingView;
  }
}
