import { recordingTimestampSensor } from "./utilities/activity-time";
import {
  mdiTune,
  mdiDoorbellVideo,
  mdiLockOpenVariantOutline,
  mdiPaletteOutline,
  mdiPlayCircleOutline,
  mdiViewDashboardOutline,
} from "@mdi/js";
import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { compactConfig, extraConfig, needsInlineViewer, normalizeConfig } from "./config";
import {
  localize,
  type TranslationKey,
} from "./localize";
import { ensureNativeCameraAvailable } from "./media/native-camera-adapter";
import type {
  ConfigFormSchema,
  HomeAssistant,
  NormalizedConfig,
  RingViewConfig,
} from "./types";
import { validateEntities } from "./utilities/entity-validation";
import { isRingMqttEventSelect } from "./utilities/recording-source";
import { snapshotDirectoryWarning } from "./utilities/snapshot";
import {
  availableIntegrations, cameraChoices, cameraSetup, pairedSource, sameCamera,
  type CameraChoices, type SetupKind,
} from "./utilities/camera-setup";

type EditorData = NormalizedConfig & { _integration?: SetupKind; _camera?: string };
type Draft = { kind?: SetupKind; sources: RingViewConfig; confirm?: boolean };
const sourceKeys = ["recording_entity", "live_entity", "snapshot_entity",
  "last_activity_entity", "doorbell_entity"] as const;

function profile(choices: CameraChoices, config: RingViewConfig): SetupKind | undefined {
  if (choices.mqtt.includes(config.recording_entity)) {
    return choices.ringStreams.includes(config.live_entity) ? "mixed" : "mqtt";
  }
  if (choices.ring.includes(config.recording_entity)) {
    return choices.snapshots.includes(config.snapshot_entity ?? "") ? "mixed" : "ring";
  }
  return undefined;
}

function cameras(choices: CameraChoices, kind?: SetupKind) {
  if (kind === "mixed") return [
    ...(choices.snapshots.length ? choices.ring : []),
    ...(choices.ringStreams.length ? choices.mqtt : []),
  ];
  return kind === "mqtt" ? choices.mqtt : kind === "ring" ? choices.ring : [];
}

// The native HA picker draws entity pictures. Represent an MQTT event selector
// by its camera only when that mapping is unambiguous in both directions.
function cameraOptions(hass: HomeAssistant, choices: CameraChoices, kind?: SetupKind) {
  const ids = cameras(choices, kind);
  const pictures = ids.map(id => choices.mqtt.includes(id)
    ? pairedSource(hass, id, choices.snapshots) ?? pairedSource(hass, id, choices.streams) ?? id
    : id);
  return new Map(ids.map((id, i) => {
    const picture = pictures[i]!;
    return [pictures.indexOf(picture) === pictures.lastIndexOf(picture) ? picture : id, id];
  }));
}

function setupFields(hass: HomeAssistant, choices: CameraChoices, kind?: SetupKind): ConfigFormSchema[] {
  const kinds = availableIntegrations(choices);
  if (!kinds.length) return [];
  const labels = { ring: "Ring", mqtt: "Ring-MQTT", mixed: localize(hass, "editor.mixed") };
  const fields: ConfigFormSchema[] = kinds.length === 1
    ? [{ name: "_integration", type: "constant", value: labels[kinds[0]!] }]
    : [{ name: "_integration", required: true, selector: { select: {
      mode: "box", options: kinds.map(value => ({ value, label: labels[value] })),
    } } }];
  const include_entities = [...cameraOptions(hass, choices, kind).keys()];
  if (include_entities.length) {
    fields.push({ name: "_camera", required: true, selector: { entity: { include_entities } } });
  }
  return fields;
}

function mqttHint(hass: HomeAssistant, choices: CameraChoices, config: EditorData): string | undefined {
  if (config._integration !== "mqtt") return;
  const mixed = availableIntegrations(choices).includes("mixed");
  if (!choices.mqtt.length) {
    return localize(hass, mixed ? "editor.mqtt_events_mixed" : "editor.mqtt_events");
  }
  if (choices.streams.includes(config.live_entity)) return;
  if (!config.recording_entity && choices.streams.length) return localize(hass, "editor.choose_camera");
  const hint = localize(hass, choices.streams.length ? "editor.mqtt_choose_stream" : "editor.mqtt_add_stream");
  return mixed && choices.ringStreams.length ? hint + " " + localize(hass, "editor.mqtt_use_mixed") : hint;
}

function configSchema(
  hass: HomeAssistant,
  config: EditorData,
  choices: CameraChoices,
  pending?: Draft,
): ConfigFormSchema[] {
  const kind = config._integration;
  const event = isRingMqttEventSelect(hass, config.recording_entity);
  const still = Boolean(config.snapshot_entity);
  const heading = (name: string): ConfigFormSchema => ({ name, type: "constant" });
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
  const idle = !config.dashboard_autoplay;
  const dashboard = [
    toggle("dashboard_controls"),
    pick("opening_view", { ...modes, last_used: "editor.last_used" }, true),
    toggle("dashboard_autoplay"),
  ];
  if (idle || config.dashboard_controls) {
    dashboard.push(pick("dashboard_tap_action", {
      fullscreen: "editor.tap_fullscreen",
      play: idle ? "editor.tap_play" : "editor.tap_player",
    }, true));
  }
  if (idle && (!event || still)) {
    dashboard.push(pick("preview_source", {
      ...(!event ? { last_recording: "editor.preview_recording" as const } : {}),
      live: "editor.preview_live",
      default: "editor.preview_default",
      ...(still ? { snapshot: "editor.preview_snapshot" as const } : {}),
      ...(still && !event ? { newest: "editor.preview_newest" as const } : {}),
    }, true));
  }

  const setupSelectors = setupFields(hass, choices, kind);
  const mqttDraft = pending?.kind === "mqtt";
  // With no eligible sources there is nothing to pick. Keep the integration
  // switch and the native warning visible until HA supplies the missing entity.
  if (mqttDraft && (!choices.mqtt.length || !choices.streams.length)) return setupSelectors;
  const sources: ConfigFormSchema[] = [
    { name: "recording_entity", required: true,
      selector: { entity: mqttDraft ? { include_entities: choices.mqtt }
        : { filter: [{ domain: "camera" }, { domain: "select" }] } } },
  ];
  if (event) {
    sources.push(pick("recording_selection", {
      newest: "editor.recording_selection_newest", selected: "editor.recording_selection_selected",
    }, true));
  }
  sources.push(
    { name: "live_entity", required: true,
      selector: { entity: mqttDraft ? { include_entities: choices.streams } : { domain: "camera" } } },
    ...(still || !kind || (kind !== "ring" && choices.snapshots.length)
      || ["snapshot", "newest"].includes(config.preview_source)
      ? [{ name: "snapshot_entity", required: (!!pending && kind === "mixed" && !event)
        || (idle && ["snapshot", "newest"].includes(config.preview_source)),
        selector: { entity: { domain: "camera" } } }] : []),
    { name: "last_activity_entity", selector: { entity: { filter: [
      { domain: "sensor" }, { domain: "event" }, { domain: "input_datetime" }, { domain: "binary_sensor" },
    ] } } },
    { name: "doorbell_entity", selector: { entity: { filter: [
      { domain: "event", device_class: "doorbell" }, { domain: "binary_sensor" },
    ] } } },
  );

  const automatic = kind && cameraSetup(hass, choices, kind, config.recording_entity);
  const manual = !automatic || sourceKeys.some(key => automatic[key] !== config[key]);
  const canReset = automatic?.live_entity && (kind !== "mixed" || event || automatic.snapshot_entity);
  if (!pending && canReset && manual) sources.push(heading("_reset"));
  let status: TranslationKey | undefined = manual ? "editor.manual" : undefined;
  if (pending) status = "editor.check";
  if (!hass.states[config.live_entity]) status = "editor.no_live";
  if (!hass.states[config.recording_entity]) status = "editor.choose_camera";
  const setup = [
    ...setupSelectors,
    { ...group("sources", mdiTune, sources),
      title: localize(hass, "editor.sources") + (status ? " · " + localize(hass, status) : ""),
      expanded: !!pending || !config._camera || !hass.states[config.live_entity] },
  ];
  if (pending) return setup;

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
    // Keep an existing dashboard-only choice editable if controls are later hidden.
    if (config.dashboard_controls || config.door_control_location === "dashboard_only") {
      door.push(pick("door_control_location", {
        dashboard_and_viewer: "editor.door_location_dashboard",
        viewer_only: "editor.door_location_viewer",
        dashboard_only: "editor.door_location_dashboard_only",
      }, true));
    }
  }
  const listenOnly = hass.entities?.[config.live_entity]?.platform === "generic";
  const features = [listenOnly && !config.two_way_audio ? heading("_listen_only") : toggle("two_way_audio")];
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

  const reachable = (mode: "live" | "last_recording") => config.dashboard_controls ||
    config.opening_view === "last_used" || config.opening_view === mode;
  // All sections are siblings. Conditional fields never open another panel.
  return [
    ...setup,
    group("dashboard", mdiViewDashboardOutline, dashboard),
    group("card_appearance", mdiPaletteOutline, [
      toggle("show_name"), { name: "name", selector: { text: {} } },
      ...(config.two_way_audio || config.door_entity ? [toggle("show_action_button_labels")] : []),
      toggle("show_pip_button"),
      { name: "", type: "grid", schema: [
        pick("aspect_ratio", { auto: "editor.aspect_auto", "16:9": "editor.aspect_widescreen",
          "4:3": "editor.aspect_standard", "1:1": "editor.aspect_square" }),
        pick("fit_mode", { contain: "editor.fit_contain", cover: "editor.fit_cover" }),
      ] },
    ]),
    group("features", mdiDoorbellVideo, features),
    group("door_access", mdiLockOpenVariantOutline, door),
    group("playback", mdiPlayCircleOutline, [
      ...(needsInlineViewer(config) ? [
        heading("_audio_dashboard"),
        ...(reachable("last_recording") ? [toggle("dashboard_recording_muted")] : []),
        ...(reachable("live") ? [toggle("dashboard_live_muted")] : []),
        { name: "_before_fullscreen", type: "divider" as const },
      ] : []),
      heading("_fullscreen"), toggle("fullscreen_autoplay_recording"),
      toggle("recording_muted"), toggle("live_muted"),
    ]),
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
  dashboard_autoplay: "editor.dashboard_autoplay",
  dashboard_recording_muted: "editor.dashboard_recording_muted",
  dashboard_live_muted: "editor.dashboard_live_muted",
  opening_view: "editor.opening_view",
  fullscreen_autoplay_recording: "editor.fullscreen_autoplay_recording",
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
  _integration: "editor.integration",
  _camera: "common.camera",
  dashboard: "editor.dashboard",
  _audio_dashboard: "editor.dashboard",
  _fullscreen: "editor.fullscreen",
  _listen_only: "editor.listen_only",
  aspect_ratio: "editor.aspect_ratio",
  fit_mode: "editor.fit_mode",
};

@customElement("ring-view-editor")
export class RingViewEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  @state() private config?: NormalizedConfig;
  @state() private nativeChecked = false;
  @state() private nativeAvailable = false;
  @state() private draft?: Draft;
  private remembered = new Map<string, RingViewConfig>();

  private passthrough: Record<string, unknown> = {};

  public setConfig(config: RingViewConfig): void {
    if (this.config?.recording_entity !== config.recording_entity
      || this.config.live_entity !== config.live_entity
      || this.config.snapshot_entity !== config.snapshot_entity) {
      this.draft = undefined;
      this.remembered.clear();
    }
    this.config = normalizeConfig(config);
    this.passthrough = extraConfig(config, this.config);
  }

  public connectedCallback(): void {
    super.connectedCallback();
    void ensureNativeCameraAvailable().then((available) => {
      if (!this.isConnected) return;
      this.nativeAvailable = available;
      this.nativeChecked = true;
    });
  }

  private formData(choices: CameraChoices): EditorData {
    const config = { ...this.config!, ...this.draft?.sources };
    const kinds = availableIntegrations(choices);
    const selected = this.draft?.kind ?? profile(choices, config);
    const kind = selected && kinds.includes(selected) ? selected : kinds.length === 1 ? kinds[0] : undefined;
    const camera = [...cameraOptions(this.hass!, choices, kind)]
      .find(([, id]) => id === config.recording_entity)?.[0];
    // Display one Last used choice. Only a deliberate change replaces the fallback.
    if (config.opening_view === "last_used_or_live") config.opening_view = "last_used";
    // Show the effective image without rewriting an existing YAML preference.
    if (choices.mqtt.includes(config.recording_entity) && ["last_recording", "newest"].includes(config.preview_source)) {
      config.preview_source = config.snapshot_entity ? "snapshot" : "live";
    }
    return { ...config, _integration: kind, _camera: camera };
  }

  protected render() {
    if (!this.hass || !this.config) return nothing;
    const choices = cameraChoices(this.hass, this.config);
    const data = this.formData(choices);
    const hint = mqttHint(this.hass, choices, data);
    const warnings = this.draft ? [] : validateEntities(this.hass, this.config).filter(
      (warning) =>
        !(hint && warning.kind === "live") &&
        (warning.kind !== "compatibility" || (this.nativeChecked && !this.nativeAvailable)),
    );

    const recordingSensor = !this.config.last_activity_entity
      ? recordingTimestampSensor(this.hass, this.config.recording_entity, true) : undefined;
    const disabledRecordingSensor = recordingSensor && this.hass.entities?.[recordingSensor]?.disabled_by != null;
    return html`
      ${hint ? html`<ha-alert alert-type="warning">${hint}</ha-alert>` : nothing}
      ${!this.draft && disabledRecordingSensor ? html`<ha-alert alert-type="info">${localize(this.hass, "editor.enable_recording_timestamp")}</ha-alert>` : nothing}
      ${warnings.length
        ? html`
            <div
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
        .data=${data}
        .schema=${configSchema(this.hass, data, choices, this.draft)}
        .computeLabel=${this.computeLabel}
        .computeHelper=${this.computeHelper}
        @value-changed=${this.valueChanged}
      ></ha-form>
      ${this.draft ? html`
        ${this.draft.confirm && !hint ? html`
          <ha-alert alert-type="warning">${localize(this.hass, "editor.match_hint")}</ha-alert>
          <ha-button @click=${() => this.proposeSources(this.draft!.kind, this.draft!.sources, true)}>
            ${localize(this.hass, "editor.apply_sources")}
          </ha-button>` : nothing}
        <ha-button appearance="plain" @click=${() => { this.draft = undefined; }}>
          ${localize(this.hass, "editor.cancel")}
        </ha-button>` : nothing}
    `;
  }

  private computeLabel = (schema: ConfigFormSchema) => {
    if (schema.name === "_reset") {
      return html`<ha-button appearance="plain" @click=${this.resetSources}>
        ${localize(this.hass, "editor.reset_sources")}
      </ha-button>`;
    }
    const key = LABELS[schema.name];
    return key ? localize(this.hass, key) : undefined;
  };

  private computeHelper = (schema: ConfigFormSchema): string | undefined => {
    if (schema.name === "opening_view" && this.config?.opening_view === "last_used_or_live") {
      return localize(this.hass, "editor.last_used_live_fallback");
    }
    if (schema.name === "dashboard_tap_action" && this.config && !this.config.dashboard_autoplay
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
    if (schema.name === "door_control_location" && !this.config?.dashboard_controls
      && this.config?.door_control_location === "dashboard_only") {
      return localize(this.hass, "editor.door_dashboard_hidden");
    }
    if (schema.name === "door_hold_to_activate" && !this.config?.door_hold_to_activate) {
      return localize(this.hass, "editor.single_tap");
    }
    if (schema.name === "door_control_visibility" && this.config?.door_control_visibility === "all_views") {
      return localize(this.hass, "editor.door_recordings");
    }
    if (schema.name === "dashboard_autoplay" && this.config?.dashboard_autoplay) {
      const { opening_view, dashboard_live_muted, dashboard_recording_muted } = this.config;
      const sound = (opening_view !== "last_recording" && !dashboard_live_muted)
        || (opening_view !== "live" && !dashboard_recording_muted);
      const hints = [];
      if (opening_view === "last_used" || opening_view === "last_used_or_live") hints.push(localize(this.hass, "editor.autoplay_last_used"));
      if (sound) hints.push(localize(this.hass, "editor.autoplay_sound"));
      return hints.join(" ") || undefined;
    }
    return undefined;
  };

  private resetSources = () => {
    const choices = cameraChoices(this.hass!, this.config);
    const kind = profile(choices, this.config!);
    if (kind) this.selectCamera(choices, kind, this.config!.recording_entity, true);
  };

  private selectCamera(choices: CameraChoices, kind: SetupKind, recording: string, reset = false) {
    const previous = this.config!;
    const current = profile(choices, previous);
    const key = kind + "/" + recording;
    if (current && !reset) {
      const { recording_entity, live_entity, snapshot_entity, last_activity_entity,
        doorbell_entity, recording_selection } = previous;
      this.remembered.set(current + "/" + recording_entity, {
        recording_entity, live_entity, snapshot_entity, last_activity_entity, doorbell_entity, recording_selection,
      });
    }
    const previousSources = reset ? undefined : this.remembered.get(key);
    const saved = previousSources && sourceKeys.every(field => {
      const id = previousSources[field];
      return !id || (this.hass!.states[id] && !this.hass!.entities?.[id]?.disabled_by);
    }) ? previousSources : undefined;
    const sources = saved ?? cameraSetup(this.hass!, choices, kind, recording) ?? {
      recording_entity: "", live_entity: "", snapshot_entity: undefined,
      doorbell_entity: undefined, last_activity_entity: undefined,
    };
    this.proposeSources(kind, sources, !!saved);
  }

  private proposeSources(kind: SetupKind | undefined, sources: RingViewConfig, trusted = false) {
    const hass = this.hass!;
    // Entity selectors can emit undefined when a required selection is cleared.
    sources = { ...sources, recording_entity: sources.recording_entity || "", live_entity: sources.live_entity || "" };
    const { recording_entity: recording, live_entity: live, snapshot_entity: snapshot } = sources;
    if (kind === "mqtt") {
      // A stale event, still camera or expired stream cannot complete a draft,
      // including when the user confirms a manual mapping after an HA update.
      const choices = cameraChoices(hass);
      if (!choices.mqtt.includes(recording) || !choices.streams.includes(live)) {
        this.draft = { kind, sources: { ...sources, live_entity: "" } };
        return;
      }
    }
    if (!recording || !live || (kind === "mixed" && !snapshot && !recording.startsWith("select."))) {
      this.draft = { kind, sources };
      return;
    }
    const mismatch = sourceKeys.some(key => {
      const id = sources[key];
      return id && (id !== this.config![key] || recording !== this.config!.recording_entity)
        && !sameCamera(hass, recording, id)
        && (key === "live_entity" || key === "snapshot_entity" || !!hass.entities?.[id]?.device_id);
    });
    if (!trusted && mismatch) {
      this.draft = { kind, sources, confirm: true };
      return;
    }
    this.commitSources(sources);
  }

  private commitSources(sources: RingViewConfig) {
    const previous = this.config!;
    const changed = !sameCamera(this.hass!, previous.recording_entity, sources.recording_entity)
      || !sameCamera(this.hass!, previous.live_entity, sources.live_entity);
    this.draft = undefined;
    const event = isRingMqttEventSelect(this.hass!, sources.recording_entity);
    const fallback = sources.snapshot_entity ? "snapshot" : event ? "live" : "last_recording";
    const adjust = (!sources.snapshot_entity && ["snapshot", "newest"].includes(previous.preview_source))
      || (event && ["last_recording", "newest"].includes(previous.preview_source));
    this.applyChanges({
      ...sources,
      ...(changed ? { door_entity: undefined, door_contact_entity: undefined, name: undefined } : {}),
      ...(adjust ? { preview_source: fallback } : {}),
    });
  }

  private valueChanged = (event: CustomEvent<{ value: Partial<EditorData> }>): void => {
    if (!this.config || !this.hass) return;
    const choices = cameraChoices(this.hass, this.config);
    const before = this.formData(choices);
    const value = { ...before, ...event.detail.value };
    const kind = value._integration;
    if (kind && !availableIntegrations(choices).includes(kind)) return;
    if (kind && (kind !== before._integration || value._camera !== before._camera)) {
      const options = cameraOptions(this.hass, choices, kind);
      const ids = [...options.values()];
      const chosen = value._camera && options.get(value._camera);
      if (kind === before._integration && !chosen) return;
      const id = chosen || (ids.includes(before.recording_entity) ? before.recording_entity
        : pairedSource(this.hass, before.recording_entity, ids) ?? (ids.length === 1 ? ids[0] : undefined));
      this.selectCamera(choices, kind, id ?? "");
      return;
    }
    // HA emits the entire form. Only persist changed configuration fields.
    const delta = Object.fromEntries(Object.keys(this.config).filter(key => {
      const k = key as keyof NormalizedConfig;
      return before[k] !== value[k];
    }).map(key => [key, value[key as keyof NormalizedConfig]]));
    if (this.draft && "recording_entity" in delta && kind && cameras(choices, kind).includes(value.recording_entity)) {
      this.selectCamera(choices, kind, value.recording_entity);
      return;
    }
    if (this.draft || sourceKeys.some(key => key in delta)) {
      const sources = {
        ...delta,
        recording_entity: value.recording_entity, live_entity: value.live_entity,
        snapshot_entity: value.snapshot_entity, last_activity_entity: value.last_activity_entity,
        doorbell_entity: value.doorbell_entity, recording_selection: value.recording_selection,
      };
      this.proposeSources(this.draft?.kind ?? profile(choices, sources), sources);
      return;
    }
    this.applyChanges(delta);
  };

  private applyChanges(changes: Partial<RingViewConfig>): void {
    if (!this.config) return;
    this.config = normalizeConfig({ ...this.config, ...changes });
    const emitted = compactConfig(this.config);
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
