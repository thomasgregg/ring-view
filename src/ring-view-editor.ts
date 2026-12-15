import { recordingTimestampSensor } from "./utilities/activity-time";
import {
  mdiCameraControl,
  mdiDoorbellVideo,
  mdiLockOpenVariantOutline,
  mdiPaletteOutline,
  mdiPlayCircleOutline,
} from "@mdi/js";
import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { needsInlineViewer, normalizeConfig } from "./config";
import {
  localize,
  localizeHaOrFallback,
  type TranslationKey,
} from "./localize";
import { ensureNativeCameraAvailable } from "./media/native-camera-adapter";
import { editorStyles } from "./styles";
import type {
  ConfigFormSchema,
  HomeAssistant,
  NormalizedConfig,
  RingViewConfig,
} from "./types";
import { validateEntities } from "./utilities/entity-validation";
import { isRingMqttEventSelect } from "./utilities/recording-source";
import { snapshotDirectoryWarning } from "./utilities/snapshot";
import { cameraChoices, cameraSetup, type SetupKind } from "./utilities/camera-setup";

function configSchema(
  hass: HomeAssistant,
  config: NormalizedConfig,
): ConfigFormSchema[] {
  const pick = (name: keyof NormalizedConfig, values: Record<string, TranslationKey>,
    required = false): ConfigFormSchema => ({
    name, required,
    selector: { select: { mode: "dropdown", options: Object.entries(values).map(
      ([value, key]) => ({ value, label: localize(hass, key) }),
    ) } },
  });
  const toggle = (name: keyof NormalizedConfig): ConfigFormSchema =>
    ({ name, selector: { boolean: {} } });
  const group = (name: string, iconPath: string, schema: ConfigFormSchema[]): ConfigFormSchema =>
    ({ name, iconPath, type: "expandable", flatten: true, schema });
  const modes = { last_recording: "common.last_recording", live: "common.live" } as const;
  const idle = config.dashboard_start === "on_demand";
  const dashboard = [
    toggle("dashboard_controls"),
    pick("dashboard_start", { on_demand: "editor.dashboard_start_on_demand", ...modes }, true),
  ];
  if (idle || config.dashboard_controls) {
    dashboard.push(pick("dashboard_tap_action", {
      fullscreen: "editor.tap_fullscreen",
      play: idle ? "editor.tap_play" : "editor.tap_player",
    }, true));
  }
  if (idle) {
    dashboard.push(pick("preview_source", {
      last_recording: "editor.preview_recording",
      live: "editor.preview_live",
      default: "editor.preview_default",
      snapshot: "editor.preview_snapshot",
      newest: "editor.preview_newest",
    }, true));
    if (config.preview_source === "newest") {
      dashboard.push(pick("preview_fallback", {
        last_recording: "editor.fallback_recording", snapshot: "editor.fallback_snapshot",
      }, true));
    }
  }

  const sources: ConfigFormSchema[] = [
    { name: "recording_entity", required: true,
      selector: { entity: { filter: [{ domain: "camera" }, { domain: "select" }] } } },
  ];
  if (isRingMqttEventSelect(hass, config.recording_entity)) {
    sources.push(pick("recording_selection", {
      newest: "editor.recording_selection_newest", selected: "editor.recording_selection_selected",
    }, true));
  }
  sources.push(
    { name: "live_entity", required: true, selector: { entity: { domain: "camera" } } },
    { name: "snapshot_entity", required: idle && ["snapshot", "newest"].includes(config.preview_source),
      selector: { entity: { domain: "camera" } } },
    { name: "last_activity_entity", selector: { entity: { filter: [
      { domain: "sensor" }, { domain: "event" }, { domain: "input_datetime" }, { domain: "binary_sensor" },
    ] } } },
    { name: "doorbell_entity", selector: { entity: { filter: [
      { domain: "event", device_class: "doorbell" }, { domain: "binary_sensor" },
    ] } } },
  );

  const door: ConfigFormSchema[] = [
    { name: "door_entity", selector: { entity: { domain: "lock" } } },
  ];
  if (config.door_entity) {
    door.push(
      { name: "door_contact_entity", selector: { entity: { domain: "binary_sensor" } } },
      pick("door_action", { unlock: "editor.door_action_unlock", open: "editor.door_action_open" }, true),
      pick("door_control_visibility", {
        live_only: "editor.door_visibility_live", all_views: "editor.door_visibility_all",
      }, true),
      toggle("door_hold_to_activate"),
    );
    if (config.dashboard_controls) {
      door.push(pick("door_control_location", {
        viewer_only: "editor.door_location_viewer", dashboard_and_viewer: "editor.door_location_dashboard",
      }, true));
    }
  }
  const features = [toggle("two_way_audio")];
  if (config.two_way_audio) {
    features.push({ name: "talkback_provider", selector: { select: { mode: "dropdown", options: [
      { value: "auto", label: localize(hass, "editor.talkback_auto") },
      { value: "home_assistant", label: "Home Assistant" },
      { value: "ring_view", label: "Ring View" },
    ] } } });
  }
  features.push(toggle("show_snapshot_button"));
  if (config.show_snapshot_button) {
    features.push({ name: "snapshot_directory", required: true, selector: { text: {} } });
  }

  // All sections are siblings. Conditional fields never open another panel.
  return [
    ...dashboard,
    group("card_appearance", mdiPaletteOutline, [
      toggle("show_name"), { name: "name", selector: { text: {} } },
      toggle("show_action_button_labels"), toggle("show_pip_button"),
      { name: "", type: "grid", schema: [
        pick("aspect_ratio", { auto: "editor.aspect_auto", "16:9": "editor.aspect_widescreen",
          "4:3": "editor.aspect_standard", "1:1": "editor.aspect_square" }),
        pick("fit_mode", { contain: "editor.fit_contain", cover: "editor.fit_cover" }),
      ] },
    ]),
    group("features", mdiDoorbellVideo, features),
    group("door_access", mdiLockOpenVariantOutline, door),
    group("playback", mdiPlayCircleOutline, [
      ...(needsInlineViewer(config) ? [toggle("dashboard_recording_muted"), toggle("dashboard_live_muted")] : []),
      pick("default_mode", modes), toggle("remember_last_mode"), toggle("autoplay_recording"),
      toggle("recording_muted"), toggle("live_muted"),
    ]),
    group("sources", mdiCameraControl, sources),
  ];
}

const LABELS: Record<string, TranslationKey> = {
  recording_entity: "editor.recording_entity",
  recording_selection: "editor.recording_selection",
  live_entity: "editor.live_entity",
  snapshot_entity: "editor.snapshot_entity",
  show_snapshot_button: "editor.show_snapshot_button",
  snapshot_directory: "editor.snapshot_directory",
  dashboard_controls: "editor.dashboard_controls",
  dashboard_tap_action: "editor.dashboard_tap_action",
  features: "editor.features",
  sources: "editor.sources",
  playback: "editor.playback",
  dashboard_start: "editor.dashboard_start",
  dashboard_recording_muted: "editor.dashboard_recording_muted",
  dashboard_live_muted: "editor.dashboard_live_muted",
  default_mode: "editor.default_mode",
  remember_last_mode: "editor.remember_last_mode",
  autoplay_recording: "editor.autoplay_recording",
  recording_muted: "editor.recording_muted",
  live_muted: "editor.live_muted",
  two_way_audio: "editor.two_way_audio",
  talkback_provider: "editor.talkback_provider",
  doorbell_entity: "editor.doorbell_entity",
  door_access: "editor.door_access",
  door_entity: "editor.door_entity",
  door_contact_entity: "editor.door_contact_entity",
  door_action: "editor.door_action",
  door_control_visibility: "editor.door_control_visibility",
  door_hold_to_activate: "editor.door_hold_to_activate",
  door_control_location: "editor.door_control_location",
  card_appearance: "editor.card_appearance",
  name: "editor.name",
  show_name: "editor.show_name",
  last_activity_entity: "editor.last_activity_entity",
  show_action_button_labels: "editor.show_action_button_labels",
  show_pip_button: "editor.show_pip_button",
  preview_source: "editor.preview_source",
  preview_fallback: "editor.preview_fallback",
  aspect_ratio: "editor.aspect_ratio",
  fit_mode: "editor.fit_mode",
};

const HELPERS: Record<string, TranslationKey> = {
  recording_entity: "editor.helper_recording_entity",
  recording_selection: "editor.helper_recording_selection",
  live_entity: "editor.helper_live_entity",
  show_snapshot_button: "editor.helper_show_snapshot_button",
  dashboard_start: "editor.helper_dashboard_start",
  dashboard_recording_muted: "editor.helper_dashboard_recording_muted",
  dashboard_live_muted: "editor.helper_dashboard_live_muted",
  default_mode: "editor.helper_default_mode",
  remember_last_mode: "editor.helper_remember_last_mode",
  autoplay_recording: "editor.helper_autoplay_recording",
  recording_muted: "editor.helper_recording_muted",
  live_muted: "editor.helper_live_muted",
  two_way_audio: "editor.helper_two_way_audio",
  doorbell_entity: "editor.helper_doorbell_entity",
  door_entity: "editor.helper_door_entity",
  door_contact_entity: "editor.helper_door_contact_entity",
  door_action: "editor.helper_door_action",
  door_control_visibility: "editor.helper_door_control_visibility",
  door_hold_to_activate: "editor.helper_door_hold_to_activate",
  door_control_location: "editor.helper_door_control_location",
  show_name: "editor.helper_show_name",
  last_activity_entity: "editor.helper_last_activity_entity",
  show_action_button_labels: "editor.helper_show_action_button_labels",
  show_pip_button: "editor.helper_show_pip_button",
  preview_source: "editor.helper_preview_source",
  snapshot_entity: "editor.helper_snapshot_entity",
  preview_fallback: "editor.helper_preview_fallback",
};

@customElement("ring-view-editor")
export class RingViewEditor extends LitElement {
  public static styles = editorStyles;

  @property({ attribute: false }) public hass?: HomeAssistant;
  @state() private config?: NormalizedConfig;
  @state() private nativeChecked = false;
  @state() private nativeAvailable = false;
  @state() private setup?: { kind: SetupKind; recording: string; extra: string };

  private passthrough: Record<string, unknown> = {};

  public setConfig(config: RingViewConfig): void {
    // Home Assistant and extensions may own additional fields (visibility, card_mod, ...).
    this.passthrough = Object.fromEntries(Object.entries(config).filter(([key]) =>
      !["dashboard_behavior", "preview", "appearance", "viewer", "performance", "show_mode_icon"].includes(key)));
    if (this.config?.recording_entity !== config.recording_entity
      || this.config.live_entity !== config.live_entity) this.setup = undefined;
    this.config = normalizeConfig(config);
    for (const key of Object.keys(this.config)) delete this.passthrough[key];
  }

  public connectedCallback(): void {
    super.connectedCallback();
    void ensureNativeCameraAvailable().then((available) => {
      if (!this.isConnected) return;
      this.nativeAvailable = available;
      this.nativeChecked = true;
    });
  }

  private renderSetup(hass: HomeAssistant, config: NormalizedConfig) {
    const choices = cameraChoices(hass);
    const kinds: SetupKind[] = [];
    if (choices.ring.length) kinds.push("ring");
    if (choices.mqtt.length && choices.streams.length) kinds.push("mqtt");
    if (choices.ring.length && choices.snapshots.length) kinds.push("mixed");
    if (!kinds.length) return nothing;
    const labels = { ring: "Ring", mqtt: "Ring-MQTT", mixed: localize(hass, "editor.mixed") };
    const current = choices.mqtt.includes(config.recording_entity) ? "mqtt"
      : config.snapshot_entity && choices.snapshots.includes(config.snapshot_entity) ? "mixed" : "ring";
    const preferred = this.setup?.kind ?? current;
    const kind = kinds.includes(preferred) ? preferred : kinds[0]!;
    const cameras = kind === "mqtt" ? choices.mqtt : choices.ring;
    const extras = kind === "mixed" ? choices.snapshots : kind === "mqtt" ? choices.streams : [];
    const recording = this.setup?.recording ?? config.recording_entity;
    const extra = this.setup?.extra ?? (kind === "mixed" ? config.snapshot_entity : config.live_entity) ?? "";
    const pair = cameraSetup(hass, choices, kind, recording, extra);
    const picker = (key: "recording" | "extra", label: TranslationKey, ids: string[], selected: string) =>
      html`<label>${localize(hass, label)}
        <select @change=${(event: Event) => {
          const value = (event.target as HTMLSelectElement).value;
          this.setup = { kind, recording, extra: key === "recording" ? "" : extra, [key]: value };
        }}>
          <option value="" .selected=${!ids.includes(selected)}>${localize(hass, "editor.choose_camera")}</option>
          ${ids.map(id => html`<option value=${id} .selected=${id === selected}>
            ${hass.states[id]?.attributes.friendly_name ?? id} · ${id}
          </option>`)}
        </select>
      </label>`;
    return html`<div class="setup">
      ${kinds.length > 1 ? html`<div class="providers" role="group" aria-label=${localize(hass, "editor.integration")}>
        ${kinds.map(option => html`<button type="button" aria-pressed=${String(option === kind)}
          @click=${() => {
            if (option === kind) return;
            const ids = option === "mqtt" ? choices.mqtt : choices.ring;
            this.setup = { kind: option, recording: ids.includes(recording) ? recording : "", extra: "" };
          }}>${labels[option]}</button>`)}
      </div>` : nothing}
      ${picker("recording", "common.camera", cameras, recording)}
      ${extras.length ? picker("extra", kind === "mixed" ? "editor.snapshot_entity" : "editor.live_entity", extras, extra) : nothing}
      ${this.setup ? html`<small>${localize(hass, "editor.match_hint")}</small>
        <div class="setup-actions">
          <button type="button" @click=${() => { this.setup = undefined; }}>${localize(hass, "editor.cancel")}</button>
          <button type="button" ?disabled=${!pair} @click=${() => {
            if (!pair) return;
            this.setup = undefined;
            const changed = config.recording_entity !== pair.recording_entity || config.live_entity !== pair.live_entity;
            this.applyChanges({
              ...pair,
              ...(changed ? { door_entity: undefined, door_contact_entity: undefined, name: undefined } : {}),
              ...(!pair.snapshot_entity && ["snapshot", "newest"].includes(config.preview_source)
                ? { preview_source: "last_recording" as const } : {}),
            });
          }}>${localize(hass, "editor.apply_sources")}</button>
        </div>` : nothing}
    </div>`;
  }

  protected render() {
    if (!this.hass || !this.config) return nothing;
    const warnings = validateEntities(this.hass, this.config).filter(
      (warning) =>
        warning.kind !== "compatibility" ||
        (this.nativeChecked && !this.nativeAvailable),
    );

    const recordingSensor = !this.config.last_activity_entity
      ? recordingTimestampSensor(this.hass, this.config.recording_entity, true) : undefined;
    const disabledRecordingSensor = recordingSensor && this.hass.entities?.[recordingSensor]?.disabled_by != null;
    return html`
      ${this.renderSetup(this.hass, this.config)}
      ${disabledRecordingSensor ? html`<ha-alert alert-type="info">${localize(this.hass, "editor.enable_recording_timestamp")}</ha-alert>` : nothing}
      ${warnings.length
        ? html`
            <div
              class="warnings"
              role="status"
              aria-label=${localize(this.hass, "editor.warnings")}
            >
              ${warnings.map(
                (warning) => html`
                  <ha-alert alert-type="warning">${warning.message}</ha-alert>
                `,
              )}
            </div>
          `
        : nothing}
      <ha-form
        .hass=${this.hass}
        .data=${this.config}
        .schema=${configSchema(this.hass, this.config)}
        .computeLabel=${this.computeLabel}
        .computeHelper=${this.computeHelper}
        @value-changed=${this.valueChanged}
      ></ha-form>
    `;
  }

  private computeLabel = (schema: ConfigFormSchema): string | undefined => {
    const key = LABELS[schema.name];
    if (!key) return undefined;
    const label = localize(this.hass, key);
    if (
      schema.required
      || ![
        "name",
        "snapshot_entity",
        "door_contact_entity",
        "last_activity_entity",
      ].includes(
        schema.name,
      )
    ) return label;
    const optional = localizeHaOrFallback(
      this.hass,
      "ui.panel.lovelace.editor.card.config.optional",
      "common.optional",
    );
    return `${label} (${optional})`;
  };

  private computeHelper = (schema: ConfigFormSchema): string | undefined => {
    if (schema.name === "dashboard_tap_action" && this.config?.dashboard_start === "on_demand"
      && !this.config.dashboard_controls && this.config.dashboard_tap_action === "play") {
      return localize(this.hass, "editor.helper_second_tap");
    }
    if (schema.name === "snapshot_directory" && this.config) {
      const warning = snapshotDirectoryWarning(this.config.snapshot_directory);
      if (warning === "public") {
        return localize(this.hass, "editor.helper_snapshot_directory_public");
      }
      if (warning === "custom") {
        return localize(this.hass, "editor.helper_snapshot_directory_custom");
      }
      return undefined;
    }
    const key = HELPERS[schema.name];
    return key ? localize(this.hass, key) : undefined;
  };

  private valueChanged = (event: CustomEvent<{ value: RingViewConfig }>): void => {
    this.setup = undefined;
    this.applyChanges(event.detail.value);
  };

  private applyChanges(changes: Partial<RingViewConfig>): void {
    if (!this.config) return;
    const next = normalizeConfig({
      ...this.config,
      ...changes,
    });
    this.config = next;
    const inactiveDoorOptions = new Set([
      "door_contact_entity",
      "door_action",
      "door_control_visibility",
      "door_hold_to_activate",
      "door_control_location",
    ]);
    const emitted = Object.fromEntries(
      Object.entries(next).filter(
        ([key, value]) =>
          value !== undefined
          && (key !== "recording_selection"
            || next.recording_entity.startsWith("select."))
          && (Boolean(next.door_entity) || !inactiveDoorOptions.has(key)),
      ),
    ) as unknown as RingViewConfig;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config: { ...this.passthrough, ...emitted } },
        bubbles: true,
        composed: true,
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ring-view-editor": RingViewEditor;
  }
}
