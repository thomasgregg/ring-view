import { html, nothing } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { mdiMicrophone, mdiMicrophoneOff, mdiDoorOpen, mdiLockOpenVariantOutline } from "@mdi/js";
import { actionLabels, localize, type TranslationKey } from "./localize";
import type { HomeAssistant, NormalizedConfig } from "./types";

export function doorVisible(config: NormalizedConfig, inline: boolean, live: boolean) {
  return !!config.door_entity && config.door_control_location !== (inline ? "viewer_only" : "dashboard_only")
    && (live || config.door_control_visibility === "all_views");
}

export function idleDoorIcon(config: NormalizedConfig) {
  return config.door_action === "open" ? mdiDoorOpen : mdiLockOpenVariantOutline;
}

interface Handlers {
  down: (event: PointerEvent) => void;
  end: (event: PointerEvent) => void;
  keyDown: (event: KeyboardEvent) => void;
  keyUp: (event: KeyboardEvent) => void;
  blur: () => void;
  click?: (event: MouseEvent) => void;
}
interface Action {
  label: TranslationKey;
  path?: string;
  disabled: boolean;
  holding: boolean;
  active?: boolean;
  working?: boolean;
  success?: boolean;
  error?: boolean;
  contact?: "open" | "unknown" | "closed";
  feedback?: boolean;
  handlers: Handlers;
}
type Visitors = { preview: true; talk: boolean; door: boolean } |
  { preview?: false; talk?: Action; door?: Action; native: boolean; idle: boolean;
    resume: boolean; hover: (e: PointerEvent) => void };

export function visitorControls(hass: HomeAssistant | undefined, config: NormalizedConfig, state: Visitors) {
  if (!state.talk && !state.door) return nothing;
  const action = (talk: boolean, item: Action | boolean | undefined) => {
    if (!item) return nothing;
    const a = typeof item === "boolean" ? undefined : item;
    const open = config.door_action === "open";
    const label = actionLabels(hass, a?.label ?? (talk ? "talkback.hold_to_talk"
      : config.door_hold_to_activate ? open ? "door.hold_to_open" : "door.hold_to_unlock"
      : open ? "door.open" : "door.unlock"));
    const unknown = a?.contact === "unknown" ? localize(hass, "door.contact_unknown") : undefined;
    const title = unknown ? label.full + ". " + unknown : label.full;
    const classes = classMap({
      "visitor-action": true, "camera-control": true, "talk-action": talk, "door-action": !talk,
      active: !!a?.active, holding: !!a?.holding, working: !!a?.working, success: !!a?.success, error: !!a?.error,
      "contact-open": a?.contact === "open", "contact-unknown": !!unknown,
    });
    const path = a?.path ?? (talk ? a?.active ? mdiMicrophone : mdiMicrophoneOff : idleDoorIcon(config));
    const content = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>
      ${!config.show_action_button_labels ? nothing : talk ? html`<span>${localize(hass, "talkback.talk_short")}</span>`
        : html`<span class="door-action-copy"><span>${label.visible}</span>${unknown
          ? html`<span class="door-contact-state">${unknown}</span>` : nothing}</span>`}`;
    if (!a) return html`<span class=${classes} title=${title}>${content}</span>`;
    const h = a.handlers;
    return html`<button type="button" class=${classes} title=${title} aria-label=${title}
      aria-pressed=${talk ? String(!!a.active) : nothing} aria-busy=${talk ? nothing : String(!!a.working)}
      aria-describedby=${a.feedback ? "ring-view-door-feedback" : nothing} ?disabled=${a.disabled}
      @contextmenu=${(e: Event) => e.preventDefault()} @click=${h.click}
      @pointerdown=${h.down} @pointerup=${h.end} @pointercancel=${h.end} @lostpointercapture=${h.end}
      @keydown=${h.keyDown} @keyup=${h.keyUp} @blur=${h.blur}>${content}</button>`;
  };
  const hover = state.preview ? undefined : state.hover;
  return html`<div class="visitor-controls" aria-hidden=${state.preview ? "true" : nothing}
    ?data-native=${!state.preview && state.native} ?data-idle=${!state.preview && state.idle}
    ?data-resume=${!state.preview && state.resume} @pointerenter=${hover} @pointerleave=${hover}>
    <div class=${classMap({ "visitor-action-dock": true, "door-only": !state.talk,
      "talk-only": !state.door, "icon-only": !config.show_action_button_labels })}
      role=${state.preview ? nothing : "group"}
      aria-label=${state.preview ? nothing : localize(hass, "door.actions")}>
      ${action(true, state.talk)}${action(false, state.door)}
    </div></div>`;
}
