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
import { entityIsUnavailable, isRecordingSource, supportsStream, validateEntities } from "./utilities/entity-validation";
import { isRingMqttEventSelect } from "./utilities/recording-source";
import { snapshotDirectoryWarning } from "./utilities/snapshot";
import {
  cameraChoices, cameraSetup, physicalCameras, sameCamera,
  type CameraChoices, type PhysicalCamera,
} from "./utilities/camera-setup";

type SourceField = "_recordings" | "_live" | "_snapshot";
type EditorData = NormalizedConfig & Partial<Record<SourceField | "_camera", string>>;
type Draft = { sources: RingViewConfig; confirm?: boolean; invalidRecording?: boolean };
const sourceKeys = ["recording_entity", "live_entity", "snapshot_entity",
  "last_activity_entity", "doorbell_entity"] as const;

function cameraFor(cameras: PhysicalCamera[], recording: string) {
  return cameras.find(camera => camera.ring === recording || camera.mqtt === recording);
}

// Keep the entity IDs in the form only. Unmatched manual choices stay in
// Camera sources, never presented as a different provider.
function providerFields(hass: HomeAssistant, camera: PhysicalCamera, config: RingViewConfig) {
  const fields: { name: SourceField; current: string; options: { label: string; value: string }[] }[] = [];
  const add = (name: SourceField, current: string, ring?: string, other?: string, label = "Ring-MQTT") => {
    if (ring && other && (current === ring || current === other)) {
      fields.push({ name, current, options: [{ label: "Ring", value: ring }, { label, value: other }] });
    }
  };
  add("_recordings", config.recording_entity, camera.ring, camera.mqtt);
  add("_live", config.live_entity, camera.ringLive, camera.stream, "RTSP");
  const current = config.snapshot_entity ?? config.live_entity;
  if (hass.entities?.[config.live_entity]?.platform === "generic" && (camera.ringLive || camera.snapshot)) {
    // An unassigned snapshot follows Live. Keep that option visible alongside
    // both still providers so an RTSP user can switch in either direction.
    const options = [
      ...(camera.ringLive ? [{ label: "Ring", value: camera.ringLive }] : []),
      ...(camera.snapshot ? [{ label: "Ring-MQTT", value: camera.snapshot }] : []),
      { label: camera.stream === config.live_entity ? "RTSP" : localize(hass, "common.live"), value: config.live_entity },
    ];
    if (options.some(option => option.value === current)) fields.push({ name: "_snapshot", current, options });
  } else {
    add("_snapshot", current, camera.ringLive, camera.snapshot);
  }
  return fields;
}

function resetCandidate(
  hass: HomeAssistant, config: RingViewConfig, choices: CameraChoices, camera?: PhysicalCamera,
): RingViewConfig | undefined {
  if (!camera) return;
  // A temporary outage must never turn a reset into a provider change.
  if (sourceKeys.some(key => {
    const id = config[key];
    return id && (key === "doorbell_entity" && id.startsWith("event.")
      ? !hass.states[id] || hass.states[id]!.state === "unavailable"
      : entityIsUnavailable(hass.states[id]));
  })) return;
  const automatic = cameraSetup(hass, choices, camera);
  if (!automatic.live_entity) return;
  if (sourceKeys.some(key => automatic[key] !== config[key])
    || (camera.mqtt === config.recording_entity && automatic.recording_selection !== config.recording_selection)) {
    return automatic;
  }
}

function sourceSummary(hass: HomeAssistant, config: RingViewConfig, camera?: PhysicalCamera): string {
  const { recording_entity: recording, live_entity: live, snapshot_entity: still } = config;
  if (!camera || (live !== camera.ringLive && live !== camera.stream)
    || (still && ![camera.snapshot, camera.ringLive, camera.stream].includes(still))) {
    return localize(hass, "editor.custom");
  }
  const ring = recording === camera.ring || live === camera.ringLive || (still && still === camera.ringLive);
  const mqtt = recording === camera.mqtt || (still && still === camera.snapshot);
  if (ring && mqtt) return "Ring + Ring-MQTT";
  if (mqtt) return "Ring-MQTT";
  return live === camera.stream || (still && still === camera.stream) ? "Ring + RTSP" : "Ring";
}

function configSchema(
  hass: HomeAssistant,
  config: EditorData,
  choices: CameraChoices,
  cameras: PhysicalCamera[],
  pending?: Draft,
): ConfigFormSchema[] {
  const camera = cameraFor(cameras, config.recording_entity);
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

  const setupSelectors: ConfigFormSchema[] = [];
  if (cameras.length) {
    setupSelectors.push({ name: "_camera", required: true,
      selector: { entity: { include_entities: cameras.map(item => item.picture) } } });
  }
  const sources: ConfigFormSchema[] = [];
  if (camera && !pending) {
    for (const { name, options } of providerFields(hass, camera, config)) {
      sources.push({ name, required: true, selector: { select: { mode: "box", options } } });
    }
  }
  if (sources.length) {
    sources.push({ name: "_before_overrides", type: "divider" }, heading("_overrides"));
  }
  sources.push({ name: "recording_entity", required: true,
    selector: { entity: { filter: [{ domain: "camera" }, { domain: "select" }] } } });
  if (event) {
    sources.push(pick("recording_selection", {
      newest: "editor.recording_selection_newest", selected: "editor.recording_selection_selected",
    }, true));
  }
  const streams = [...choices.ringStreams, ...choices.streams];
  sources.push(
    { name: "live_entity", required: true,
      selector: { entity: pending && !config.live_entity && streams.length
        ? { include_entities: streams } : { domain: "camera" } } },
    { name: "snapshot_entity", required: idle && ["snapshot", "newest"].includes(config.preview_source),
      selector: { entity: { domain: "camera" } } },
    { name: "last_activity_entity", selector: { entity: { filter: [
      { domain: "sensor" }, { domain: "event" }, { domain: "input_datetime" }, { domain: "binary_sensor" },
    ] } } },
    { name: "doorbell_entity", selector: { entity: { filter: [
      { domain: "event", device_class: "doorbell" }, { domain: "binary_sensor" },
    ] } } },
  );

  if (!pending && resetCandidate(hass, config, choices, camera)) sources.push(heading("_reset"));
  const needsReview = !!pending || entityIsUnavailable(hass.states[config.recording_entity])
    || !isRecordingSource(hass, config.recording_entity)
    || entityIsUnavailable(hass.states[config.live_entity]) || !supportsStream(hass.states[config.live_entity])
    || (idle && ["snapshot", "newest"].includes(config.preview_source) && !still);
  const summary = needsReview ? localize(hass, "editor.check") : sourceSummary(hass, config, camera);
  const setup = [
    ...setupSelectors,
    { ...group("sources", mdiTune, sources),
      title: localize(hass, "editor.sources") + " · " + summary,
      expanded: needsReview || !config._camera },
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
  const features = [listenOnly ? heading("_listen_only") : toggle("two_way_audio")];
  if (config.two_way_audio && !listenOnly) {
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
      ...((config.two_way_audio && !listenOnly) || config.door_entity ? [toggle("show_action_button_labels")] : []),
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
  _recordings: "editor.recordings",
  _overrides: "editor.overrides",
  _live: "editor.live_video",
  _snapshot: "editor.snapshot_image",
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
  private remembered = new Map<string, Pick<RingViewConfig,
    "recording_selection" | "preview_source">>();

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

  private formData(choices: CameraChoices, cameras: PhysicalCamera[]): EditorData {
    const config: EditorData = { ...this.config!, ...this.draft?.sources };
    const camera = cameraFor(cameras, config.recording_entity);
    config._camera = camera?.picture;
    if (camera && !this.draft) {
      for (const field of providerFields(this.hass!, camera, config)) config[field.name] = field.current;
    }
    // Display one Last used choice. Only a deliberate change replaces the fallback.
    if (config.opening_view === "last_used_or_live") config.opening_view = "last_used";
    // Show the effective image without rewriting an existing YAML preference.
    if (choices.mqtt.includes(config.recording_entity) && ["last_recording", "newest"].includes(config.preview_source)) {
      config.preview_source = config.snapshot_entity ? "snapshot" : "live";
    }
    return config;
  }

  protected render() {
    if (!this.hass || !this.config) return nothing;
    const choices = cameraChoices(this.hass, this.config);
    const cameras = physicalCameras(this.hass, choices);
    const data = this.formData(choices, cameras);
    const warnings = this.draft ? [] : validateEntities(this.hass, this.config).filter(
      (warning) =>
        (warning.kind !== "compatibility" || (this.nativeChecked && !this.nativeAvailable)),
    );

    const recordingSensor = !this.config.last_activity_entity
      ? recordingTimestampSensor(this.hass, this.config.recording_entity, true) : undefined;
    const disabledRecordingSensor = recordingSensor && this.hass.entities?.[recordingSensor]?.disabled_by != null;
    return html`
      ${this.draft && !this.draft.confirm ? html`<ha-alert alert-type="warning">${localize(this.hass,
        this.draft.invalidRecording ? "editor.invalid_recording" : !data.recording_entity
          ? "editor.choose_camera" : "editor.no_live")}</ha-alert>` : nothing}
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
        .schema=${configSchema(this.hass, data, choices, cameras, this.draft)}
        .computeLabel=${this.computeLabel}
        .computeHelper=${this.computeHelper}
        @value-changed=${this.valueChanged}
      ></ha-form>
      ${this.draft ? html`
        ${this.draft.confirm ? html`
          <ha-alert alert-type="warning">${localize(this.hass, "editor.match_hint")}</ha-alert>
          <ha-button @click=${() => this.proposeSources(this.draft!.sources, true)}>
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
    if (schema.name === "sources" && schema.title) return schema.title;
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
    const choices = cameraChoices(this.hass!);
    const camera = cameraFor(physicalCameras(this.hass!, choices), this.config!.recording_entity);
    const automatic = resetCandidate(this.hass!, this.config!, choices, camera);
    if (!automatic) return;
    this.remembered.clear();
    this.proposeSources(automatic);
  };

  private changeProvider(camera: PhysicalCamera, choices: CameraChoices, field: SourceField, id: string) {
    const { recording_entity, live_entity, snapshot_entity, last_activity_entity,
      recording_selection, doorbell_entity, preview_source } = this.config!;
    const sources: RingViewConfig = { recording_entity, live_entity, snapshot_entity,
      last_activity_entity, recording_selection, doorbell_entity };
    if (field === "_recordings") {
      this.remembered.set(recording_entity, { recording_selection, preview_source });
      const previous = this.remembered.get(id);
      const defaults = cameraSetup(this.hass!, choices, camera, id);
      sources.recording_entity = id;
      sources.recording_selection = previous?.recording_selection ?? defaults.recording_selection;
      const old = cameraSetup(this.hass!, choices, camera, recording_entity);
      if (!last_activity_entity || last_activity_entity === old.last_activity_entity) {
        sources.last_activity_entity = defaults.last_activity_entity;
      }
      if (previous?.preview_source) sources.preview_source = previous.preview_source;
    } else if (field === "_live") {
      // Keep an implicit Ring snapshot independent of the new stream.
      if (!snapshot_entity && live_entity === camera.ringLive && camera.snapshot) {
        sources.snapshot_entity = live_entity;
      }
      if (snapshot_entity === id && !["snapshot", "newest"].includes(preview_source)) {
        sources.snapshot_entity = undefined;
      }
      sources.live_entity = id;
    } else {
      sources.snapshot_entity = id === live_entity && !["snapshot", "newest"].includes(preview_source)
        ? undefined : id;
    }
    this.proposeSources(sources);
  }

  private proposeSources(sources: RingViewConfig, trusted = false) {
    const hass = this.hass!;
    sources = { ...sources, recording_entity: sources.recording_entity || "", live_entity: sources.live_entity || "" };
    const { recording_entity: recording, live_entity: live } = sources;
    // Re-check the actual states even on confirmation. Keep existing offline
    // entities editable, but never commit a new stale stream or a still as Live.
    const unavailable = (id: string) => {
      const entry = hass.entities?.[id];
      return entityIsUnavailable(hass.states[id]) || entry?.disabled_by
        || (entry?.device_id && hass.devices?.[entry.device_id]?.disabled_by);
    };
    if ((live !== this.config!.live_entity || this.draft)
      && (unavailable(live) || !supportsStream(hass.states[live]))) sources.live_entity = "";
    const invalidRecording = !!recording && !isRecordingSource(hass, recording);
    if (recording !== this.config!.recording_entity && (unavailable(recording) || invalidRecording)) {
      sources.recording_entity = "";
    }
    if (!sources.recording_entity || !sources.live_entity) {
      this.draft = { sources, invalidRecording };
      return;
    }
    const newCamera = !sameCamera(hass, recording, this.config!.recording_entity);
    const mismatch = sourceKeys.some(key => {
      const id = sources[key];
      return id && (id !== this.config![key] || newCamera)
        && !sameCamera(hass, recording, id)
        && (key === "live_entity" || key === "snapshot_entity" || !!hass.entities?.[id]?.device_id);
    });
    if (!trusted && mismatch) {
      this.draft = { sources, confirm: true };
      return;
    }
    this.commitSources(sources);
  }

  private commitSources(sources: RingViewConfig) {
    const previous = this.config!;
    // The recording identifies the physical camera. An external stream may
    // have a separate registry device even when it shows the same door.
    const changed = !sameCamera(this.hass!, previous.recording_entity, sources.recording_entity)
      || (!sameCamera(this.hass!, previous.live_entity, sources.live_entity)
        && !sameCamera(this.hass!, sources.recording_entity, sources.live_entity));
    this.draft = undefined;
    if (changed) this.remembered.clear();
    const event = isRingMqttEventSelect(this.hass!, sources.recording_entity);
    const fallback = sources.snapshot_entity ? "snapshot" : event ? "live" : "last_recording";
    const preview = sources.preview_source ?? previous.preview_source;
    const adjust = (!sources.snapshot_entity && ["snapshot", "newest"].includes(preview))
      || (event && ["last_recording", "newest"].includes(preview));
    this.applyChanges({
      ...sources,
      ...(changed ? { door_entity: undefined, door_contact_entity: undefined, name: undefined } : {}),
      ...(adjust ? { preview_source: fallback } : {}),
    });
  }

  private valueChanged = (event: CustomEvent<{ value: Partial<EditorData> }>): void => {
    if (!this.config || !this.hass) return;
    const choices = cameraChoices(this.hass, this.config);
    const cameras = physicalCameras(this.hass, choices);
    const before = this.formData(choices, cameras);
    const value = { ...before, ...event.detail.value };
    if (value._camera !== before._camera) {
      const camera = cameras.find(item => item.picture === value._camera);
      if (camera) {
        this.remembered.clear();
        this.proposeSources(cameraSetup(this.hass, choices, camera));
      }
      return;
    }
    const camera = cameraFor(cameras, before.recording_entity);
    if (camera && !this.draft) {
      for (const { name, current, options } of providerFields(this.hass, camera, before)) {
        const id = value[name];
        if (id === current) continue;
        if (id && options.some(option => option.value === id)) this.changeProvider(camera, choices, name, id);
        return;
      }
    }
    // HA emits the entire form. Only persist changed configuration fields.
    const delta = Object.fromEntries(Object.keys(this.config).filter(key => {
      const k = key as keyof NormalizedConfig;
      return before[k] !== value[k];
    }).map(key => [key, value[key as keyof NormalizedConfig]]));
    if (this.draft || sourceKeys.some(key => key in delta)) {
      const sources = {
        ...delta,
        recording_entity: value.recording_entity, live_entity: value.live_entity,
        snapshot_entity: value.snapshot_entity, last_activity_entity: value.last_activity_entity,
        doorbell_entity: value.doorbell_entity, recording_selection: value.recording_selection,
      };
      this.proposeSources(sources);
      return;
    }
    if ("preview_source" in delta) {
      for (const saved of this.remembered.values()) delete saved.preview_source;
    }
    if (Object.keys(delta).length) this.applyChanges(delta);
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
