import {
  mdiCameraOutline, mdiDoorOpen, mdiFullscreen, mdiLockOpenVariantOutline,
  mdiMicrophoneOff, mdiPictureInPictureBottomRight,
} from "@mdi/js";
import { LitElement, css, html, nothing, type TemplateResult } from "lit";
import { customElement, property } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { localize } from "./localize";
import { modeLabel, renderModeIcon } from "./mode-icon";
import { dialogStyles } from "./styles";
import type { CameraMode, HomeAssistant, NormalizedConfig } from "./types";
import { supportsRingTalkback } from "./utilities/entity-validation";

type Slot = TemplateResult | typeof nothing;

function icon(path: string) {
  return html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`;
}

export function modeSwitch(
  hass: HomeAssistant | undefined, mode: CameraMode,
  select?: (mode: CameraMode) => void, keyDown?: (event: KeyboardEvent) => void,
) {
  const tab = (value: CameraMode, name: string) => {
    const label = modeLabel(value, hass);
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

export function dashboardHeader({
  hass, title, activityId, bell, snapshot, pip, modes, expand,
}: {
  hass: HomeAssistant; title?: string; activityId?: string;
  bell?: Slot; snapshot: Slot; pip: Slot; modes: Slot; expand?: () => void;
}) {
  const count = Number(snapshot !== nothing) + Number(pip !== nothing);
  const label = localize(hass, "viewer.expand_aria");
  return html`<header class=${classMap({
    header: true, "without-controls": modes === nothing, "has-pip": pip !== nothing,
    "camera-actions-one": count === 1, "camera-actions-two": count === 2,
  })}>
    ${title || activityId ? html`<div class="header-copy"><div class="camera-identity">
      ${title ? html`<h2 id="ring-view-dialog-title">${title}</h2>` : nothing}
      ${activityId ? html`<ring-view-activity-time dashboard .hass=${hass}
        .entityId=${activityId}></ring-view-activity-time>` : nothing}
    </div></div>` : nothing}
    <div class="header-actions">
      ${bell}
      ${count ? html`<div class="camera-actions">${snapshot}${pip}</div>` : nothing}
      ${modes !== nothing ? html`<button class="icon-button camera-control expand" type="button"
        aria-label=${label} title=${label} @click=${expand}>${icon(mdiFullscreen)}</button>` : nothing}
    </div>
    ${modes}
  </header>`;
}

// The editor borrows the dashboard layout without constructing a player,
// microphone, PiP controller or door action. No event handlers are supplied.
@customElement("ring-view-preview-controls")
export class PreviewControls extends LitElement {
  static styles = [dialogStyles, css`
    :host([inline]) { position: absolute; inset: 0; pointer-events: none; }
    .body { background: transparent; }
  `];

  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) config!: NormalizedConfig;
  @property({ attribute: false }) mode!: CameraMode;
  @property({ attribute: false }) cameraName?: string;
  @property({ attribute: false }) activityId?: string;

  protected render() {
    const { config, hass, mode } = this;
    const live = mode === "live";
    const talk = live && config.two_way_audio && supportsRingTalkback(hass, config.live_entity);
    const door = !!config.door_entity && config.door_control_location !== "viewer_only"
      && (live || config.door_control_visibility === "all_views");
    const labels = config.show_action_button_labels;
    const open = config.door_action === "open";
    return html`<div class="body">
      ${dashboardHeader({
        hass, title: this.cameraName, activityId: this.activityId, modes: modeSwitch(hass, mode),
        snapshot: live && config.show_snapshot_button
          ? html`<span class="icon-button camera-control more snapshot-camera">${icon(mdiCameraOutline)}</span>` : nothing,
        pip: config.show_pip_button
          ? html`<span class="icon-button camera-control pip-action">${icon(mdiPictureInPictureBottomRight)}</span>` : nothing,
      })}
      ${talk || door ? html`<div class="visitor-controls"><div class=${classMap({
        "visitor-action-dock": true, "door-only": !talk, "talk-only": !door, "icon-only": !labels,
      })}>
        ${talk ? html`<span class="visitor-action camera-control talk-action">
          ${icon(mdiMicrophoneOff)}${labels ? html`<span>${localize(hass, "talkback.talk_short")}</span>` : nothing}
        </span>` : nothing}
        ${door ? html`<span class="visitor-action camera-control door-action">
          ${icon(open ? mdiDoorOpen : mdiLockOpenVariantOutline)}
          ${labels ? html`<span class="door-action-copy">${localize(hass, open ? "door.open_short" : "door.unlock")}</span>` : nothing}
        </span>` : nothing}
      </div></div>` : nothing}
    </div>`;
  }
}
