import { LatestClip } from "./media/latest-recording";
import { doorVisible, visitorControls } from "./visitor-controls";
import { capabilities, TalkProbe } from "./utilities/camera-capabilities";
import { bothModes, stillOnly } from "./utilities/camera-resolver";
import {
  mdiArrowLeft, mdiBellRingOutline, mdiClose, mdiDotsVertical, mdiPlayBoxMultipleOutline, mdiVideoOutline, mdiCameraOutline, mdiFullscreen,
  mdiPictureInPictureBottomRight, mdiPictureInPictureBottomRightOutline,
} from "@mdi/js";
import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { keyed } from "lit/directives/keyed.js";
import { localize, localizeHaOrFallback, type TranslationKey } from "./localize";
import { modeLabel, renderModeIcon } from "./mode-icon";
import { dialogStyles } from "./styles";
import type { CameraMode, HomeAssistant, NormalizedConfig } from "./types";

type Slot = TemplateResult | typeof nothing;

function icon(path: string) {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`;
}

type MediaAction =
  | { preview: true; kind: "snapshot" | "pip" }
  | { preview?: false; kind: "snapshot"; open: boolean; toggle: () => void; keyDown: (event: KeyboardEvent) => void }
  | { preview?: false; kind: "pip"; waiting: boolean; active: boolean; busy: boolean;
      prepare: () => void; toggle: () => void };

// The editor shares the button face and idle tooltip, but its still image
// must never receive focus, start playback or invoke a device action.
export function mediaAction(hass: HomeAssistant | undefined, overlay: boolean, action: MediaAction) {
  const snapshot = action.kind === "snapshot";
  const pip = !action.preview && action.kind === "pip" ? action : undefined;
  const classes = `icon-button ${overlay ? "camera-control" : "chrome-action"} ${snapshot ? "more snapshot-camera" : "pip-action"}`;
  const label = localize(hass, snapshot ? "snapshot.options" : pip?.waiting ? "viewer.pip_waiting"
    : pip?.active ? "viewer.pip_exit" : "viewer.pip_enter");
  const glyph = icon(snapshot ? mdiCameraOutline
    : pip?.active ? mdiPictureInPictureBottomRightOutline : mdiPictureInPictureBottomRight);

  if (action.preview) return html`<span aria-hidden="true" class=${classes} title=${label}>${glyph}</span>`;
  if (action.kind === "snapshot") return html`<button type="button" class=${classes}
    title=${label} aria-label=${label} aria-haspopup="menu" aria-expanded=${String(action.open)}
    aria-controls="viewer-menu" @click=${action.toggle} @keydown=${action.keyDown}>${glyph}</button>`;
  return html`<button type="button" class=${classes} title=${label} aria-label=${label}
    aria-pressed=${String(action.active)} ?disabled=${action.waiting}
    aria-disabled=${String(action.waiting || action.busy)}
    @pointerdown=${(event: PointerEvent) => {
      if (event.button === 0 && !action.waiting) action.prepare();
    }}
    @click=${action.toggle}>${glyph}</button>`;
}

export function modeSwitch(
  hass: HomeAssistant | undefined, mode: CameraMode,
  select?: (mode: CameraMode) => void, keyDown?: (event: KeyboardEvent) => void,
  selectedRecording = false,
) {
  const tab = (value: CameraMode, name: string) => {
    const label = selectedRecording && value === "last_recording" ? localize(hass, "history.selected") : modeLabel(value, hass);
    return html`<button id="ring-view-tab-${name}" class="mode-button ${name}"
      type="button" role="tab" aria-label=${label} title=${label}
      aria-selected=${String(mode === value)} tabindex=${select && mode === value ? "0" : "-1"}
      @click=${select ? () => select(value) : undefined} @keydown=${keyDown}>
      ${renderModeIcon(value)}
    </button>`;
  };
  return html`<div class="mode-switch" role="tablist" aria-label=${localize(hass, "viewer.camera_view")}>
    ${tab("last_recording", "recording")}${tab("live", "live")}
  </div>`;
}

export function dashboardToolbarPosition(config?: NormalizedConfig): "top" | "bottom" | undefined {
  if (!config?.dashboard_controls) return;
  if (config.dashboard_control_layout === "toolbar") return "top";
  if (config.dashboard_control_layout === "bottom") return "bottom";
}

// Reserve equal columns on both sides of the mode switch. Each additional
// action needs 50px on the right and the same amount of space on the left.
export type Overflow = "all" | "extras" | undefined;
export function toolbarOverflow(width: number, modes: boolean, count: number): Overflow {
  if (!width || count < 2) return;
  if (width < (modes ? 430 : 290)) return "all";
  if (count === 3 && width < (modes ? 530 : 340)) return "extras";
  return;
}

// Observe the card itself, including editor and grid resizes without window events.
export class ToolbarSize {
  private width = 0;
  private height = 0;

  overflow(layout: "toolbar" | "overlay" | "viewer", modes: boolean, history: boolean, snapshot: boolean, pip: boolean, trailingClose = false): Overflow {
    const count = Number(history) + Number(snapshot) + Number(pip);
    if (layout === "toolbar" || trailingClose) return toolbarOverflow(this.width, modes, count);
    if (!modes || !this.width || count < 2) return;
    if (layout === "overlay") {
      // Short overlays need the lower row for visitor controls.
      return !history && this.height < 190 && this.width < 430 ? "all" : undefined;
    }
    // Close sits on the left in the viewer, freeing one slot on the right.
    if (this.width < 320) return "all";
    if (count === 3 && this.width < 430) return "extras";
    return;
  }

  private observer?: ResizeObserver;
  private toolbar?: HTMLElement;

  constructor(private host: LitElement) {
    host.addController(this);
  }

  hostUpdated() {
    const toolbar = this.host.shadowRoot?.querySelector<HTMLElement>(".viewer-header, .header")?.parentElement ?? undefined;
    if (this.toolbar === toolbar || typeof ResizeObserver === "undefined") return;
    this.hostDisconnected();
    if (!toolbar) return;
    this.toolbar = toolbar;
    this.observer = new ResizeObserver(([entry]) => {
      if (!entry || entry.target !== this.toolbar || !entry.contentRect.width) return;
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      if (width === this.width && height === this.height) return;
      this.height = height;
      this.width = width;
      this.host.requestUpdate();
    });
    this.observer.observe(toolbar);
  }

  hostDisconnected() {
    this.observer?.disconnect();
    this.toolbar = undefined;
    this.width = this.height = 0;
  }
}

export interface PlaybackStatus {
  state: "connecting" | "reconnecting" | "loading" | "live" | "disconnected";
  label: TranslationKey;
  announcement?: TranslationKey;
}

function toolbarStatus(hass: HomeAssistant, status: PlaybackStatus, details?: () => void) {
  const label = localize(hass, status.label);
  if (!details) return html`<span class="toolbar-status" data-status=${status.state}>${label}</span>`;
  const hint = localizeHaOrFallback(hass, "ui.components.camera-player.show_details", "viewer.stream_details");
  return html`<button type="button" class="toolbar-status" data-status=${status.state}
    title=${hint} aria-label=${label + ", " + hint} @click=${details}>${label}</button>`;
}

export function historyAction(hass: HomeAssistant, overlay: boolean, history?: (() => void) | "preview") {
  const classes = "icon-button history " + (overlay ? "camera-control" : "chrome-action");
  const historyTitle = localize(hass, "history.title");
  return !history ? nothing : history === "preview"
    ? html`<span aria-hidden="true" class=${classes} title=${historyTitle}>${icon(mdiPlayBoxMultipleOutline)}</span>`
    : html`<button type="button" class=${classes} title=${historyTitle}
        aria-label=${historyTitle} @click=${history}>${icon(mdiPlayBoxMultipleOutline)}</button>`;
}

export function cameraHeader({
  hass, title, activityId, recordingTime, status, details, bell, snapshot, pip, modes, expand, back, close, doorbell, overlay, history, overflow, more, menu,
}: {
  hass: HomeAssistant; title?: string; activityId?: string; recordingTime?: number; overlay: boolean;
  status?: PlaybackStatus; details?: () => void;
  bell: Slot; snapshot: Slot; pip: Slot; modes: Slot;
  history?: (() => void) | "preview";
  expand?: () => void; back?: () => void; close?: () => void; doorbell?: boolean;
  overflow?: Overflow; menu?: Slot;
  more?: { open: boolean; toggle: () => void; keyDown: (event: KeyboardEvent) => void };
}) {
  const hasAge = !!activityId || recordingTime !== undefined;
  const historyButton = historyAction(hass, overlay, history);
  const count = overflow ? 1 : Number(snapshot !== nothing) + Number(pip !== nothing) + Number(!!history);
  const label = localize(hass, "viewer.expand_aria");
  const expandButton = expand ? html`<button class="icon-button ${overlay ? "camera-control" : "chrome-action"} expand"
    type="button" aria-label=${label} title=${label} @click=${expand}>${icon(mdiFullscreen)}</button>` : nothing;
  const moreClass = "icon-button overflow " + (overlay ? "camera-control" : "chrome-action");
  const moreLabel = localize(hass, "viewer.more_actions");
  const moreButton = !overflow ? nothing : !more
    ? html`<span aria-hidden="true" class=${moreClass} title=${moreLabel}>${icon(mdiDotsVertical)}</span>`
    : html`<button type="button" class=${moreClass} title=${moreLabel}
        aria-label=${moreLabel} aria-haspopup="menu" aria-expanded=${String(more.open)} aria-controls="viewer-menu"
        @click=${more.toggle} @keydown=${more.keyDown}>${icon(mdiDotsVertical)}</button>`;
  if (overlay) return html`<header class=${classMap({
    header: true, "without-controls": !expand, "has-pip": pip !== nothing,
    "camera-actions-one": count === 1, "camera-actions-two": count === 2, "camera-actions-three": count === 3,
  })}>
    ${title || hasAge ? html`<div class="header-copy"><div class="camera-identity">
      ${title ? html`<h2 id="ring-view-dialog-title" title=${title}>${title}</h2>` : nothing}
      ${hasAge ? html`<ring-view-activity-time dashboard .hass=${hass}
        .entityId=${activityId} .recordingTime=${recordingTime}></ring-view-activity-time>` : nothing}
    </div></div>` : nothing}
    <div class="header-actions">
      ${bell}
      ${!overflow && count ? html`<div class="camera-actions">${historyButton}${snapshot}${pip}</div>` : nothing}
      ${expandButton}${moreButton}
    </div>
    ${modes}
  </header>`;

  const navigation = (action: "back" | "close", click: () => void) => {
    const path = action === "back" ? mdiArrowLeft : mdiClose;
    const label = localize(hass, action === "back" ? "history.back" : "viewer.close_aria");
    return customElements.get("ha-icon-button")
      ? html`<ha-icon-button class="chrome-action ${action}" .path=${path} .label=${label} @click=${click}></ha-icon-button>`
      : html`<button type="button" class="icon-button chrome-action ${action}" aria-label=${label}
          title=${action === "back" ? label : localizeHaOrFallback(hass, "ui.common.close", "common.close")}
          @click=${click}>${icon(path)}</button>`;
  };
  return html`
    <header class="viewer-header" ?data-doorbell=${doorbell}>
      <div class="viewer-heading">
        ${back ? navigation("back", back) : close ? navigation("close", close) : bell}
        ${title || status || hasAge ? html`<div class="camera-title">
          ${title ? html`<h2 id="ring-view-dialog-title" title=${title}>${title}</h2>` : nothing}
          ${status ? toolbarStatus(hass, status, details)
            : hasAge ? html`<ring-view-activity-time .hass=${hass}
                .entityId=${activityId} .recordingTime=${recordingTime}></ring-view-activity-time>` : nothing}
        </div>` : nothing}
        ${close ? bell : nothing}
      </div>
      ${modes}
      <div class="viewer-actions">
        ${overflow ? nothing : historyButton}${overflow === "all" ? nothing : snapshot}${overflow ? nothing : pip}${expandButton}${moreButton}
        ${back && close ? navigation("close", close) : nothing}
      </div>
      ${menu}
    </header>
  `;
}

export function ringIndicator(hass: HomeAssistant | undefined, until?: number) {
  const label = localize(hass, "ring.alert");
  return html`<span class="ring-indicator" role="status" aria-live="polite" aria-label=${label} title=${label}>
    ${keyed(until, icon(mdiBellRingOutline))}
    <span class="sr-only">${label}</span>
  </span>`;
}

export function openLivePrompt(hass: HomeAssistant | undefined, visitors: boolean, select: () => void) {
  return html`<div class=${classMap({
    "state-layer": true, "doorbell-alert-layer": true, "with-visitor-controls": visitors,
  })} role="status" aria-live="polite">
    <div class="state-card"><div class="state-actions">
      <button class="action-button camera-control primary" type="button" @click=${select}>
        ${icon(mdiVideoOutline)}<span>${localize(hass, "ring.open_live")}</span>
      </button>
    </div></div>
  </div>`;
}

// Keep the initial preview tab in sync with the actions the mock viewer can show.
export function previewActions(hass: HomeAssistant, config: NormalizedConfig, expanded: boolean, native?: boolean) {
  const controls = !stillOnly(config) && (expanded || config.dashboard_controls);
  const camera = capabilities(hass, config, native);
  const talk = controls && config.two_way_audio && camera.talk !== "no" && camera.talk !== "offline";
  const door = controls && doorVisible(config, !expanded, true);
  const snapshot = controls && !!config.live_entity && camera.snapshot !== "no" && config.show_snapshot_button;
  return { talk, snapshot, door, liveDoor: door && config.door_control_visibility === "live_only" };
}

// Editor navigation only changes the local view over a still. No media or
// device controls are mounted, even when the preview opens as a modal.
@customElement("ring-view-preview-controls")
export class PreviewControls extends LitElement {
  static styles = [dialogStyles, css`
    :host, :host([inline]) { display: block; position: absolute; inset: 0; z-index: auto; }
    :host([inline]) .body { background: transparent; }
    dialog.dialog {
      --ring-view-dialog-height-limited-width: calc((100dvh - 34px - var(--viewer-header-height)) * var(--ring-view-aspect-ratio, 16 / 9));
      position: fixed; box-sizing: border-box; padding: 0; margin: 0; max-width: 100vw;
    }
    dialog.dialog::backdrop { background: rgba(0, 0, 0, 0.58); }
    dialog .body { aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9); }
  `];

  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) config!: NormalizedConfig;
  @property({ attribute: false }) mode!: CameraMode;
  @property({ attribute: false }) cameraName!: string;
  @property({ attribute: false }) activityId?: string;
  @property({ attribute: false }) poster?: string;
  @property({ attribute: false }) posterError?: (event: Event) => void;
  @property({ attribute: false }) expanded = false;
  @property({ attribute: false }) ringingUntil?: number;
  @property({ attribute: false }) select?: (mode: CameraMode) => void;
  @property({ attribute: false }) toggleViewer?: () => void;

  private readonly toolbarSize = new ToolbarSize(this);
  private readonly talkProbe = new TalkProbe();

  private readonly latest = new LatestClip(this, () => this.watchLatest());
  private watchLatest() {
    this.latest.watch(this.isConnected && (this.expanded || this.config?.dashboard_controls)
      ? this.hass : undefined, this.config);
  }

  protected updated() {
    this.watchLatest();
    const modal = this.renderRoot.querySelector("dialog");
    if (modal?.isConnected && !modal.open) modal.showModal();
  }

  private keyDown = (event: KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const live = event.key === "ArrowRight" || event.key === "End";
    this.select?.(live ? "live" : "last_recording");
    this.renderRoot.querySelector<HTMLElement>(live ? ".mode-button.live" : ".mode-button.recording")?.focus();
  };

  protected render() {
    const { config, hass, mode, expanded } = this;
    const controls = !stillOnly(config) && (expanded || config.dashboard_controls);
    const position = expanded ? undefined : dashboardToolbarPosition(config);
    const live = mode === "live";
    const actions = previewActions(hass, config, expanded, this.talkProbe.read(hass, config, this));
    const talk = live && actions.talk;
    const door = actions.door && (live || !actions.liveDoor);
    const overlay = !expanded && !position;
    const toolbar = {
      hass, modes: controls && (bothModes(config) || !!this.latest.item) ? modeSwitch(hass, mode, this.select, this.keyDown) : nothing,
      bell: this.ringingUntil ? ringIndicator(hass, this.ringingUntil) : nothing,
      snapshot: live && actions.snapshot
        ? mediaAction(hass, overlay, { preview: true, kind: "snapshot" }) : nothing,
      pip: controls && config.show_pip_button
        ? mediaAction(hass, overlay, { preview: true, kind: "pip" }) : nothing,
    } as const;
    const history = capabilities(hass, config).history;
    const header = history || expanded || controls || config.show_name || this.activityId || this.ringingUntil
      ? cameraHeader({
          overflow: this.toolbarSize.overflow(overlay ? "overlay" : expanded ? "viewer" : "toolbar",
            toolbar.modes !== nothing, !!history, toolbar.snapshot !== nothing, toolbar.pip !== nothing),
          ...toolbar, overlay, history: history ? "preview" : undefined, title: expanded || config.show_name ? this.cameraName : undefined,
          activityId: live ? undefined : this.activityId,
          expand: !expanded && controls ? this.toggleViewer ?? (() => {}) : undefined,
          close: expanded ? this.toggleViewer : undefined,
          doorbell: expanded && (!!config.doorbell_entity || !!this.ringingUntil),
        }) : nothing;
    const body = html`<div class="body">
      ${expanded ? html`<img class="poster" src=${this.poster || nothing} alt=${this.cameraName} @error=${this.posterError}>`
        : position ? nothing : header}
      ${this.ringingUntil && config.live_entity && !live ? openLivePrompt(hass, talk || door, () => this.select?.("live")) : nothing}
      ${visitorControls(hass, config, { preview: true, talk, door })}
    </div>`;
    if (position) return html`<div class="dashboard-toolbar">
      ${position === "top" ? header : nothing}
      ${body}
      ${position === "bottom" ? header : nothing}
    </div>`;
    if (!expanded || !this.toggleViewer) return body;
    return html`<dialog class="dialog" aria-label=${localize(hass, "editor.preview_fullscreen")}
      @cancel=${(e: Event) => { e.preventDefault(); this.toggleViewer?.(); }}
      @keydown=${(e: KeyboardEvent) => e.stopPropagation()}>
      ${header}
      ${body}
    </dialog>`;
  }
}
