import { LatestClip } from "./media/latest-recording";
import { capabilities, mediaPlatforms, TalkProbe } from "./utilities/camera-capabilities";
import { recordingTimestampSensor } from "./utilities/activity-time";
import {
  mdiTune,
  mdiDoorbellVideo,
  mdiLockOpenVariantOutline,
  mdiPaletteOutline,
  mdiPlayCircleOutline,
  mdiCardOutline,
} from "@mdi/js";
import { viewerInputsChanged } from "./utilities/viewer-inputs";
import { LitElement, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { needsInlineViewer } from "./config";
import {
  localize,
  type TranslationKey,
} from "./localize";
import { ensureNativeCameraAvailable } from "./media/native-camera-adapter";
import type {
  ConfigFormSchema,
  HomeAssistant,
  NormalizedConfig,
  CardInput, CameraConfig, SourceKey,
} from "./types";
import { entityIsUnavailable, isRecordingSource, supportsStream, validateEntities } from "./utilities/entity-validation";
import { isRingMqttEventSelect } from "./utilities/recording-source";
import { snapshotDirectoryWarning } from "./utilities/snapshot";
import { sameCamera } from "./utilities/camera-setup";
import { bothModes, detectSources, primary, resolveCard, sourcesChanged, saveInput, selectable, sourceKeys, stillOnly } from "./utilities/camera-resolver";

type EditorData = NormalizedConfig & { _camera?: string; _history?: boolean };
type Draft = { input: CardInput; confirm?: boolean; issue?: TranslationKey };

function offline(h: HomeAssistant, id: string): boolean {
  const state = h.states[id];
  // A new event entity is unknown until it fires for the first time.
  return !(id.startsWith("event.") && state?.state === "unknown") && entityIsUnavailable(state);
}

function configSchema(hass: HomeAssistant, config: EditorData, input: CardInput, ids: string[], pending?: Draft, native?: boolean, archiveClip = false): ConfigFormSchema[] {
  const camera = capabilities(hass, config, native);
  const hasLive = camera.live !== "no";
  const hasClip = camera.recording !== "no" || archiveClip;
  const both = bothModes(config);
  const image = stillOnly(config);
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
  const toggle = (name: keyof EditorData): ConfigFormSchema =>
    ({ name, selector: { boolean: {} } });
  const group = (name: string, iconPath: string, schema: ConfigFormSchema[]): ConfigFormSchema =>
    ({ name, iconPath, type: "expandable", flatten: true, schema });
  const modes = { last_recording: "common.last_recording", live: "common.live" } as const;
  const idle = !config.dashboard_autoplay;
  const dashboard = [
    toggle("dashboard_controls"),
    ...(config.dashboard_controls ? [pick("dashboard_control_layout", {
      overlay: "editor.layout_overlay", toolbar: "editor.layout_toolbar", bottom: "editor.layout_bottom",
    }, true)] : []),
    ...(both ? [pick("opening_view", { ...modes, last_used: "editor.last_used" }, true)] : []),
    toggle("dashboard_autoplay"),
  ];
  if (idle || config.dashboard_controls) {
    dashboard.push(pick("dashboard_tap_action", {
      fullscreen: "editor.tap_fullscreen",
      play: idle ? "editor.tap_play" : "editor.tap_player",
    }, true));
  }
  if (idle && (both || still || camera.archive.images.length || config.event_image_entity) && (!event || (hasLive && still))) {
    dashboard.push(pick("preview_source", {
      ...(hasClip && !event ? { last_recording: "editor.preview_recording" as const } : {}),
      ...(camera.archive.images.length || config.event_image_entity ? { event: "editor.event_preview" as const } : {}),
      ...(hasLive ? { live: "editor.preview_live" as const } : {}),
      ...(both ? { default: "editor.preview_default" as const } : {}),
      ...(still ? { snapshot: "editor.preview_snapshot" as const } : {}),
      ...(hasClip && still && !event ? { newest: "editor.preview_newest" as const } : {}),
    }, true));
  }

  // Explicit choices stay editable even if a device goes offline. The
  // registry narrows automatic matches, never intentional cross-camera pairs.
  const include = (eligible: string[], selected?: string) =>
    selected && !eligible.includes(selected) ? [...eligible, selected] : eligible;
  const streams = ids.filter(id => id.startsWith("camera.") && supportsStream(hass.states[id]));
  const clips = ids.filter(id => isRecordingSource(hass, id));
  const sources: ConfigFormSchema[] = [
    { name: "live_entity", selector: { entity: { include_entities: include(streams, config.live_entity) } } },
    { name: "recording_entity", selector: { entity: { include_entities: include(clips, config.recording_entity) } } },
  ];
  const alternatives = streams.filter(id => id !== config.live_entity);
  if (config.dashboard_stream || (hasLive && !config.two_way_audio && !config.door_entity && alternatives.length)) {
    sources.push({ name: "dashboard_stream", selector: { entity: {
      include_entities: include(alternatives, config.dashboard_stream),
    } } });
  }
  if (Object.keys(hass.states).some(id => id.startsWith("image.")) || config.event_image_entity) {
    sources.push({ name: "event_image_entity", selector: { entity: { domain: "image" } } });
  }
  if (event) {
    sources.push(pick("recording_selection", {
      newest: "editor.recording_selection_newest", selected: "editor.recording_selection_selected",
    }, true));
  }
  sources.push(
    { name: "snapshot_entity", required: !config.entity && idle && ["snapshot", "newest"].includes(config.preview_source), selector: { entity: { domain: "camera" } } },
    { name: "last_activity_entity", selector: { entity: { filter: [
      { domain: "sensor" }, { domain: "event" }, { domain: "input_datetime" }, { domain: "binary_sensor" },
    ] } } },
    { name: "doorbell_entity", selector: { entity: { filter: [
      { domain: "event", device_class: "doorbell" }, { domain: "binary_sensor" },
    ] } } },
  );

  const available = !sourceKeys.some(k => config[k] && offline(hass, config[k]!));
  if (!pending && available && (!("entity" in input) || sourceKeys.some(k => input[k] !== undefined)
    || input.dashboard_stream || input.history_camera || input.event_image_entity !== undefined)) {
    sources.push(heading("_reset"));
  }
  const setup: ConfigFormSchema[] = [
    { name: "_camera", required: true, selector: { entity: { include_entities: ids } } },
    { ...group("sources", mdiTune, sources), expanded: !!pending || !available || (image && !still) },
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
  const features = hasLive && (camera.talk !== "no" || config.two_way_audio) ? [toggle("two_way_audio")] : [];
  if (hasLive && config.two_way_audio && hass.entities?.[config.live_entity]?.platform === "ring") {
    sources.push({ name: "talkback_provider", selector: { select: { mode: "dropdown", options: [
      { value: "auto", label: localize(hass, "editor.talkback_auto") },
      { value: "home_assistant", label: "Home Assistant" },
      { value: "ring_view", label: "Ring View" },
    ] } } });
  }
  if (!config.snapshotDisabled && (hasLive || hasClip)) {
    features.push(toggle("show_snapshot_button"));
    if (config.show_snapshot_button) sources.push({ name: "snapshot_directory", required: true, selector: { text: {} } });
  }
  const archives = ids.filter(id => id.startsWith("camera.") && mediaPlatforms.has(hass.entities?.[id]?.platform ?? ""));
  if ((archives.length || config.history_camera) && typeof config.history_source !== "string") {
    sources.push({ name: "history_camera", selector: { entity: { include_entities: include(archives, config.history_camera) } } });
  }
  if ((mediaPlatforms.has(camera.platform) || config.history_camera || config.history_source === false)
    && typeof config.history_source !== "string") {
    features.push(toggle("_history"));
  }
  const reachable = (mode: "live" | "last_recording") => (mode === "live" ? hasLive : hasClip) &&
    (config.dashboard_controls || config.opening_view === "last_used" || config.opening_view === mode);
  // All sections are siblings. Conditional fields never open another panel.
  return [
    ...setup,
    ...(!image ? [group("dashboard", mdiCardOutline, dashboard)] : []),
    group("card_appearance", mdiPaletteOutline, [
      toggle("show_name"), { name: "name", selector: { text: {} } },
      ...(!image && ((config.two_way_audio && hasLive) || config.door_entity) ? [toggle("show_action_button_labels")] : []),
      ...(!image ? [toggle("show_pip_button")] : []),
      { name: "", type: "grid", schema: [
        pick("aspect_ratio", { auto: "editor.aspect_auto", "16:9": "editor.aspect_widescreen",
          "4:3": "editor.aspect_standard", "1:1": "editor.aspect_square" }),
        pick("fit_mode", { contain: "editor.fit_contain", cover: "editor.fit_cover" }),
      ] },
    ]),
    ...(features.length ? [group("features", mdiDoorbellVideo, features)] : []),
    ...(!image ? [
    group("door_access", mdiLockOpenVariantOutline, door),
    group("playback", mdiPlayCircleOutline, [
      ...(needsInlineViewer(config) ? [
        heading("_audio_dashboard"),
        ...(reachable("last_recording") ? [toggle("dashboard_recording_muted")] : []),
        ...(reachable("live") ? [toggle("dashboard_live_muted")] : []),
        { name: "_before_fullscreen", type: "divider" as const },
      ] : []),
      heading("_fullscreen"),
      ...(hasClip ? [toggle("fullscreen_autoplay_recording"), toggle("recording_muted")] : []),
      ...(hasLive ? [toggle("live_muted")] : []),
    ]),
    ] : []),
  ];
}

const LABELS: Record<string, TranslationKey> = {
  dashboard_stream: "editor.dashboard_stream",
  event_image_entity: "editor.event_image_entity",
  history_camera: "editor.history_camera",
  _history: "editor.history_source",
  recording_entity: "editor.recording_entity",
  recording_selection: "editor.recording_selection",
  live_entity: "editor.live_entity",
  snapshot_entity: "editor.snapshot_entity",
  show_snapshot_button: "editor.show_snapshot_button",
  snapshot_directory: "editor.snapshot_directory",
  dashboard_controls: "editor.dashboard_controls",
  dashboard_control_layout: "editor.dashboard_control_layout",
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
  _camera: "common.camera",
  dashboard: "editor.card_behavior",
  _audio_dashboard: "editor.card",
  _fullscreen: "editor.fullscreen",
  aspect_ratio: "editor.aspect_ratio",
  fit_mode: "editor.fit_mode",
};

@customElement("ring-view-editor")
export class RingViewEditor extends LitElement {
  @property({ attribute: false }) public hass?: HomeAssistant;
  private readonly talkProbe = new TalkProbe();
  @state() private config?: NormalizedConfig;
  @state() private nativeChecked = false;
  @state() private nativeAvailable = false;
  @state() private draft?: Draft;
  private input?: CardInput;

  public setConfig(input: CardInput): void {
    this.config = resolveCard(input, this.hass, this.config);
    this.input = input;
    this.draft = undefined;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    void ensureNativeCameraAvailable().then((available) => {
      if (!this.isConnected) return;
      this.nativeAvailable = available;
      this.nativeChecked = true;
    });
  }

  private cameraIds: string[] = [];
  private candidateIds: string[] = [];
  private inventoryTimer?: number;

  public disconnectedCallback(): void {
    window.clearTimeout(this.inventoryTimer);
    this.inventoryTimer = undefined;
    super.disconnectedCallback();
  }

  private readonly latest = new LatestClip(this, () => this.watchLatest());
  private watchLatest() {
    this.latest.watch(this.isConnected && !this.draft ? this.hass : undefined, this.config);
  }
  protected updated() { this.watchLatest(); }

  private readInventory(hass: HomeAssistant): string[] {
    this.candidateIds = Object.keys(hass.states).filter(id => /^(camera|select|image)\./.test(id));
    return this.candidateIds.filter(id => selectable(hass, id));
  }

  protected shouldUpdate(changed: PropertyValues<this>): boolean {
    const previous = changed.get("hass") as HomeAssistant | undefined;
    const h = this.hass;
    if (!previous || !h || changed.size !== 1 || !this.config || this.draft
      || viewerInputsChanged(previous, h, this.config)
      || (this.input && "entity" in this.input && sourcesChanged(previous, h, this.input))
      || this.candidateIds.some(id => previous.states[id] !== h.states[id])) return true;

    // Keep the native selectors current without replacing their schema.
    const form = this.renderRoot.querySelector<HTMLElement & { hass: HomeAssistant }>("ha-form");
    if (form) form.hass = h;
    // Unregistered cameras and late states can appear without a registry
    // change. Coalesce discovery, even during sustained sensor traffic.
    if (this.isConnected && this.inventoryTimer === undefined) {
      this.inventoryTimer = window.setTimeout(() => {
        this.inventoryTimer = undefined;
        if (!this.isConnected || !this.hass) return;
        const count = this.candidateIds.length;
        const ids = this.readInventory(this.hass);
        if (count !== this.candidateIds.length || ids.length !== this.cameraIds.length || ids.some((id, i) => id !== this.cameraIds[i])) {
          this.requestUpdate();
        }
      }, 1000);
    }
    return false;
  }

  protected willUpdate() {
    window.clearTimeout(this.inventoryTimer);
    this.inventoryTimer = undefined;
    if (this.hass) this.cameraIds = this.readInventory(this.hass);
    if (this.input && this.hass) this.config = resolveCard(this.input, this.hass, this.config);
  }

  private formData(): EditorData {
    const source = this.draft?.input ?? this.input!;
    const config: EditorData = { ...(this.draft ? resolveCard(source, this.hass, this.config) : this.config!) };
    config._camera = primary(config);
    config._history = config.history_source !== false;
    if (config.event_image_entity === false) config.event_image_entity = undefined;
    if (config.dashboard_stream === "fluent") config.dashboard_stream = capabilities(this.hass!, config).fluent;
    if (config.opening_view === "last_used_or_live") config.opening_view = "last_used";
    if (!bothModes(config) && config.preview_source === "default") {
      config.preview_source = config.live_entity ? "live" : config.recording_entity ? "last_recording" : "snapshot";
    }
    if (config.recording_entity.startsWith("select.") && ["last_recording", "newest"].includes(config.preview_source)) {
      config.preview_source = config.snapshot_entity ? "snapshot" : "live";
    }
    return config;
  }

  protected render() {
    if (!this.hass || !this.config || !this.input) return nothing;
    const data = this.formData();
    const warnings = this.draft ? [] : validateEntities(this.hass, data).filter(
      (warning) =>
        (warning.kind !== "compatibility" || (this.nativeChecked && !this.nativeAvailable)),
    );

    const recordingSensor = data.recording_entity && !data.activityDisabled && !data.last_activity_entity
      ? recordingTimestampSensor(this.hass, data.recording_entity, true) : undefined;
    const disabledRecordingSensor = recordingSensor && this.hass.entities?.[recordingSensor]?.disabled_by != null;
    return html`
      ${this.draft?.issue ? html`<ha-alert alert-type="warning">${localize(this.hass, this.draft.issue)}</ha-alert>` : nothing}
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
        .schema=${configSchema(this.hass, data, this.input, this.cameraIds, this.draft, this.talkProbe.read(this.hass, data, this), !!this.latest.item)}
        .computeLabel=${this.computeLabel}
        .computeHelper=${this.computeHelper}
        @value-changed=${this.valueChanged}
      ></ha-form>
      ${this.draft ? html`
        ${this.draft.confirm ? html`
          <ha-alert alert-type="warning">${localize(this.hass, "editor.match_hint")}</ha-alert>
          <ha-button @click=${() => this.propose(this.draft!.input, true)}>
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
    const input = this.draft?.input ?? this.input;
    if (sourceKeys.some(k => schema.name === k && input?.[k] === false)) {
      return localize(this.hass, "editor.source_disabled");
    }
    if (schema.name === "recording_entity") return localize(this.hass, "editor.recording_hint");
    if (schema.name === "_history") return localize(this.hass, "editor.history_visibility");
    if (schema.name === "history_camera") return localize(this.hass, "editor.history_hint");
    if (schema.name === "dashboard_stream") return localize(this.hass, "editor.stream_hint");
    if (schema.name === "_camera" && this.config && this.hass) {
      const c = capabilities(this.hass, this.config, this.talkProbe.read(this.hass, this.config, this));
      if (mediaPlatforms.has(c.platform)) {
        const labels: TranslationKey[] = [];
        if (c.live === "yes") labels.push("common.live");
        if (c.recording === "yes" || this.latest.item) labels.push("common.last_recording");
        if (c.snapshot === "yes") labels.push("editor.show_snapshot_button");
        if (c.doorbell === "yes") labels.push("editor.doorbell_entity");
        if (c.talk === "yes") labels.push("editor.two_way_audio");
        if (c.image) labels.push("editor.event_preview");
        if (labels.length) return localize(this.hass, "editor.detected") + " · " +
          labels.map(key => localize(this.hass, key)).join(" · ");
      }
    }
    if (schema.name === "live_entity") return localize(this.hass, "editor.source_hint");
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
    if (!this.hass || !this.config || !this.input) return;
    const data = resolveCard(this.input, this.hass, this.config);
    if (sourceKeys.some(k => data[k] && offline(this.hass!, data[k]!))) return;
    const next: CameraConfig = { ...this.input, entity: primary(data) };
    for (const key of sourceKeys) delete next[key];
    delete next.recording_selection;
    delete next.event_image_entity;
    delete next.dashboard_stream;
    delete next.history_camera;
    this.propose(next);
  };

  private propose(input: CardInput, confirmed = false) {
    const h = this.hass!;
    const previous = resolveCard(this.input!, h, this.config);
    let next: NormalizedConfig;
    try {
      next = resolveCard(input, h, previous);
    } catch {
      const clip = input.recording_entity;
      this.draft = { input: this.input!, issue: typeof clip === "string" && clip.startsWith("select.")
        && !isRingMqttEventSelect(h, clip) ? "editor.invalid_recording" : "config.no_sources" };
      return;
    }
    if (stillOnly(next) && !next.snapshot_entity) {
      this.draft = { input: this.input!, issue: "config.no_sources" };
      return;
    }
    const changed = (key: SourceKey) => previous[key] !== next[key] && !!next[key];
    if (changed("recording_entity") && !isRecordingSource(h, next.recording_entity)) {
      this.draft = { input, issue: "editor.invalid_recording" };
      return;
    }
    if ((primary(previous) !== primary(next) && offline(h, primary(next)))
      || sourceKeys.some(key => changed(key) && input[key] && offline(h, next[key]!))) {
      this.draft = { input, issue: "editor.offline_source" };
      return;
    }
    // Editing an explicit legacy recording also changes primary(next).
    // Compare with the original camera until the source change is confirmed.
    const anchor = "entity" in input ? primary(next) : primary(previous);
    // A recorder can group many unrelated camera channels under one device ID.
    // Only the Ring pairing rules establish that alternate streams share the same door.
    const media = ["live_entity", "recording_entity", "snapshot_entity"] as const;
    const automatic = detectSources(h, anchor, previous);
    // Shared device IDs and MACs do not establish channel identity. Only
    // unambiguous Ring pairs can switch sources without changing the door.
    const trusted = (id: string) => {
      if (id === anchor) return true;
      if (!sameCamera(h, anchor, id)) return false;
      const pair = detectSources(h, id);
      const ring = [anchor, id, automatic.recording_entity, pair.recording_entity].some(key =>
        key && (h.entities?.[key]?.platform === "ring" || isRingMqttEventSelect(h, key)));
      return ring && (Object.values(automatic).includes(id) || Object.values(pair).includes(anchor)
        || (pair.live_entity === id && !!pair.recording_entity && pair.recording_entity === automatic.recording_entity)
        || (pair.live_entity === id && !!pair.snapshot_entity && pair.snapshot_entity === automatic.snapshot_entity));
    };
    const changedChannel = anchor === primary(previous) && media.some(key => {
      const from = previous[key], to = next[key];
      // An additional external still can be explicitly paired with an
      // existing stream. Replacing a channel is a camera change.
      if (from === to || (key === "snapshot_entity" && !from && previous.live_entity
        && to && !sameCamera(h, anchor, to))) return false;
      return Boolean((to && !trusted(to)) || (from && !trusted(from)));
    });
    if (!confirmed && (changedChannel || sourceKeys.some(key => {
      const id = next[key];
      return id && changed(key) && !sameCamera(h, anchor, id)
        && (key === "live_entity" || key === "recording_entity" || key === "snapshot_entity" || h.entities?.[id]?.device_id);
    }))) {
      this.draft = { input, confirm: true };
      return;
    }
    if (changedChannel || (changed("live_entity") && !sameCamera(h, primary(previous), next.live_entity))
      || (changed("recording_entity") && !sameCamera(h, primary(previous), next.recording_entity))) {
      input = { ...input, door_entity: undefined, door_contact_entity: undefined, name: undefined };
    }
    if (changed("live_entity") && input.two_way_audio && !trusted(next.live_entity)) {
      input = { ...input, two_way_audio: false };
    }
    if (changed("live_entity") && input.talkback_provider === "ring_view"
      && h.entities?.[next.live_entity]?.platform !== "ring") {
      input = { ...input, talkback_provider: undefined };
    }
    this.emit(input);
  }

  private valueChanged = (event: CustomEvent<{ value: Partial<EditorData> }>): void => {
    if (!this.config || !this.hass || !this.input) return;
    const before = this.formData();
    const value = { ...before, ...event.detail.value };
    if (value._camera !== before._camera) {
      const id = value._camera;
      if (!id || !selectable(this.hass, id)) return;
      const next: CameraConfig = { ...this.input, entity: id };
      for (const key of sourceKeys) delete next[key];
      delete next.recording_selection;
      delete next.preview_source;
      delete next.name;
      delete next.event_image_entity;
      delete next.dashboard_stream;
      delete next.history_camera;
      delete next.history_source;
      if (next.talkback_provider === "ring_view") delete next.talkback_provider;
      delete next.two_way_audio;
      delete next.door_entity;
      delete next.door_contact_entity;
      this.propose(next);
      return;
    }
    const delta = Object.fromEntries(Object.keys(before).filter(key => {
      const k = key as keyof EditorData;
      return !key.startsWith("_") && before[k] !== value[k];
    }).map(key => [key, value[key as keyof EditorData]]));
    const input = this.draft?.input ?? this.input;
    if (value._history !== before._history) delta.history_source = value._history ? undefined : false;
    for (const key of ["dashboard_stream", "event_image_entity", "history_camera"]) if (key in delta && !delta[key]) delta[key] = undefined;
    if (sourceKeys.some(k => k in delta)) {
      if (!("entity" in input) && !sourceKeys.some(k => k in delta && !value[k])) {
        this.propose({ ...input, ...delta } as CardInput);
        return;
      }
      const next: CameraConfig = { ...input, ...delta, entity: primary(before) } as CameraConfig;
      if (!("entity" in input)) {
        // Keep legacy cards explicit when moving to individually disabled sources.
        for (const key of sourceKeys) {
          if (input[key]) next[key] = input[key];
          else if (key === "doorbell_entity") next[key] = false;
        }
      }
      for (const key of sourceKeys) if (key in delta) next[key] = value[key] || false;
      if ("recording_entity" in delta) delete next.recording_selection;
      this.propose(next);
      return;
    }
    if (!this.draft && Object.keys(delta).length) this.emit({ ...input, ...delta } as CardInput);
  };

  private emit(input: CardInput) {
    const config = saveInput(input);
    this.setConfig(config);
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config }, bubbles: true, composed: true,
    }));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ring-view-editor": RingViewEditor;
  }
}
