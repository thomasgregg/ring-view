import { compactConfig, extraConfig, normalizeConfig } from "../config";
import type { CameraConfig, CardInput, HomeAssistant, NormalizedConfig, RingViewConfig, SourceKey } from "../types";
import { sameCamera } from "./camera-setup";
import { supportsStream } from "./entity-validation";
import { isRingMqttEventSelect, recordingUrl } from "./recording-source";
import { localize } from "../localize";

export const sourceKeys = ["live_entity", "recording_entity", "snapshot_entity",
  "last_activity_entity", "doorbell_entity"] as const;
type Sources = Partial<Record<SourceKey, string>>;
export const bothModes = (config: NormalizedConfig) => !!(config.live_entity && config.recording_entity);
export const stillOnly = (config: NormalizedConfig) => !config.live_entity && !config.recording_entity;
export const primary = (config: NormalizedConfig) =>
  config.entity || config.recording_entity || config.live_entity || config.snapshot_entity || "";

function enabled(h: HomeAssistant, id: string) {
  const entry = h.entities?.[id];
  return !entry?.disabled_by && !(entry?.device_id && h.devices?.[entry.device_id]?.disabled_by);
}

export function selectable(h: HomeAssistant, id: string): boolean {
  if (!h.states[id] || !enabled(h, id)) return false;
  if (id.startsWith("camera.")) return true;
  const entry = h.entities?.[id];
  return isRingMqttEventSelect(h, id) && ("recordingUrl" in h.states[id]!.attributes
    || !!entry?.unique_id?.endsWith("_event_select") || entry?.original_name === "Event Select"
    || (!!entry?.device_id && h.devices?.[entry.device_id]?.manufacturer?.toLowerCase() === "ring"));
}

// Keep the selected channel. Other channels on one recorder can share a device and MAC.
export function detectSources(h: HomeAssistant | undefined, id: string): Sources {
  if (!h) return id.startsWith("select.") ? { recording_entity: id } : { snapshot_entity: id };
  const entry = h.entities?.[id];
  const attrs = h.states[id]?.attributes;
  const platform = (key: string) => h.entities?.[key]?.platform;
  const stream = (key: string) => supportsStream(h.states[key]) || h.entities?.[key]?.translation_key === "live_view";
  const ring = entry?.platform === "ring";
  const select = isRingMqttEventSelect(h, id);
  const own: Sources = {};
  if (id.startsWith("select.")) own.recording_entity = id;
  else if (stream(id)) own.live_entity = id;
  else if (ring || recordingUrl(h.states[id]) || attrs?.last_video_id != null) own.recording_entity = id;
  else own.snapshot_entity = id;

  if (!ring && !select && !["mqtt", "generic"].includes(entry?.platform ?? "")) return own;
  const related = Object.keys(h.entities ?? {}).filter(key =>
    /^(camera|select|event|binary_sensor)\./.test(key) && enabled(h, key) && h.states[key] && sameCamera(h, id, key));
  const only = (filter: (key: string) => boolean) => {
    const matches = related.filter(filter);
    return matches.length === 1 ? matches[0] : undefined;
  };
  const cameras = related.filter(key => key.startsWith("camera."));
  const mqtt = only(key => key.startsWith("select.") && selectable(h, key));
  const ringDevice = entry?.device_id && h.devices?.[entry.device_id]?.manufacturer?.toLowerCase() === "ring";
  if (!ring && !select && !mqtt && !ringDevice && !cameras.some(key => platform(key) === "ring")) return own;
  const camera = (provider: string, live: boolean) =>
    only(key => key.startsWith("camera.") && platform(key) === provider && stream(key) === live);
  if (["ring", "generic"].some(provider => cameras.filter(key => platform(key) === provider && stream(key)).length > 1)
    || cameras.filter(key => platform(key) === "ring" && !stream(key)).length > 1) return own;
  own.live_entity ??= camera("ring", true) ?? camera("generic", true);
  own.recording_entity ??= camera("ring", false) ?? mqtt;
  own.snapshot_entity ??= camera("mqtt", false);
  const ding = only(key => key.startsWith("binary_sensor.") && platform(key) === "mqtt" &&
    ("lastDingTime" in h.states[key]!.attributes || "lastDing" in h.states[key]!.attributes ||
      h.entities?.[key]?.unique_id?.endsWith("_ding") === true));
  own.doorbell_entity = only(key => {
    const a = h.states[key]!.attributes;
    return key.startsWith("event.") && platform(key) === "ring"
      && (h.entities?.[key]?.translation_key === "ding" || a.device_class === "doorbell"
        || (Array.isArray(a.event_types) && a.event_types.includes("ring")));
  }) ?? ding;
  if (own.recording_entity?.startsWith("select.")) {
    own.last_activity_entity = only(key => key.startsWith("binary_sensor.") && platform(key) === "mqtt" &&
      ("lastMotionTime" in h.states[key]!.attributes || "lastMotion" in h.states[key]!.attributes)) ?? ding;
  }
  return own;
}

export function resolveCard(input: CardInput, h?: HomeAssistant): NormalizedConfig {
  if (!input || typeof input !== "object" || !("entity" in input)) return normalizeConfig(input);
  const { entity, ...settings } = input;
  if (typeof entity !== "string" || !/^(camera|select)\.[a-z0-9_]+$/.test(entity)
    || (entity.startsWith("select.") && h?.states[entity] && !isRingMqttEventSelect(h, entity))) {
    throw new Error(localize(h, "editor.choose_camera"));
  }
  const sources = detectSources(h, entity);
  if (typeof input.recording_entity === "string" && input.recording_entity.startsWith("select.")
    && h?.states[input.recording_entity] && !isRingMqttEventSelect(h, input.recording_entity)) {
    throw new Error(localize(h, "editor.invalid_recording"));
  }
  for (const key of sourceKeys) {
    const choice = input[key];
    if (choice === false) delete sources[key];
    else if (choice !== undefined) {
      if (typeof choice !== "string" || !choice) throw new Error(localize(h, "config.invalid"));
      sources[key] = choice;
    }
  }
  if (!sources.live_entity && !sources.recording_entity && !sources.snapshot_entity) {
    if (input.snapshot_entity === false || entity.startsWith("select.")) {
      if (h?.states[entity]) throw new Error(localize(h, "config.no_sources"));
    }
    sources.snapshot_entity = entity;
  }
  const raw: RingViewConfig = {
    ...settings, live_entity: sources.live_entity ?? "", recording_entity: sources.recording_entity ?? "",
    snapshot_entity: sources.snapshot_entity, doorbell_entity: sources.doorbell_entity,
    last_activity_entity: sources.last_activity_entity,
  };
  if (raw.recording_entity.startsWith("select.") && !raw.last_activity_entity) raw.recording_selection ??= "selected";
  const config = normalizeConfig(raw, true);
  config.entity = entity;
  config.snapshotDisabled = input.snapshot_entity === false;
  config.activityDisabled = input.last_activity_entity === false;
  if (!bothModes(config)) config.opening_view = config.recording_entity ? "last_recording" : "live";
  if (!config.live_entity && config.preview_source === "live") config.preview_source = "last_recording";
  if (!config.recording_entity && ["last_recording", "newest"].includes(config.preview_source)) {
    config.preview_source = config.snapshot_entity ? "snapshot" : "live";
  }
  if (!config.snapshot_entity && ["snapshot", "newest"].includes(config.preview_source)) config.preview_source = "default";
  if (stillOnly(config)) {
    config.dashboard_autoplay = false;
    config.dashboard_controls = false;
    config.dashboard_tap_action = "fullscreen";
    config.show_pip_button = false;
    config.preview_source = "snapshot";
  }
  return config;
}

/** Never persist inferred assignments or effective, capability-limited defaults. */
export function saveInput(input: CardInput): CardInput {
  if (!("entity" in input)) {
    const config = normalizeConfig(input);
    return { ...extraConfig(input, config), ...compactConfig(config) };
  }
  const raw = { ...input, recording_entity: "", live_entity: "" } as RingViewConfig;
  delete raw.snapshot_entity;
  delete raw.doorbell_entity;
  delete raw.last_activity_entity;
  const normalized = normalizeConfig(raw, true);
  const result = { ...extraConfig(raw, normalized), ...compactConfig(normalized), entity: input.entity } as CameraConfig;
  for (const key of sourceKeys) {
    if (input[key] === undefined) delete result[key];
    else result[key] = input[key];
  }
  if (input.recording_selection === "selected" || (input.recording_selection === "newest" && !input.last_activity_entity)) {
    result.recording_selection = input.recording_selection;
  }
  return result;
}
