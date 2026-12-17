import { profile, mediaPlatforms } from "./camera-capabilities";
import { compactConfig, extraConfig, normalizeConfig } from "../config";
import type { CameraConfig, CardInput, HomeAssistant, NormalizedConfig, RingViewConfig, SourceKey } from "../types";
import { sameCamera } from "./camera-setup";
import { entityIsUnavailable, supportsStream } from "./entity-validation";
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
  return isRingMqttEventSelect(h, id);
}

function relatedIds(h: HomeAssistant, id: string): string[] {
  return Object.keys(h.entities ?? {}).filter(key =>
    /^(camera|select|event|binary_sensor)\./.test(key) && enabled(h, key) && sameCamera(h, id, key));
}

// Track late state arrivals without scanning the entire registry on unrelated HA updates.
const watched = new WeakMap<object, { devices: HomeAssistant["devices"]; ids: Map<string, string[]> }>();
export function sourcesChanged(before: HomeAssistant, after: HomeAssistant, input: CameraConfig): boolean {
  const registry = after.entities;
  if (before.entities !== registry || before.devices !== after.devices) return true;
  const changed = (id: string) => before.states[id] !== after.states[id];
  if (changed(input.entity)) return true;
  if (!registry) return false;
  let cache = watched.get(registry);
  if (!cache || cache.devices !== after.devices) {
    cache = { devices: after.devices, ids: new Map() };
    watched.set(registry, cache);
  }
  for (const id of [input.entity, input.recording_entity]) {
    if (id && mediaPlatforms.has(registry[id]?.platform ?? "")) {
      if (profile(after, id).related.some(changed)) return true;
      continue;
    }
    if (!id || !["ring", "mqtt", "generic"].includes(registry[id]?.platform ?? "")) continue;
    let ids = cache.ids.get(id);
    if (!ids) {
      ids = relatedIds(after, id);
      cache.ids.set(id, ids);
    }
    if (ids.some(changed)) return true;
  }
  return false;
}

// Keep the selected channel. Other channels on one recorder can share a device and MAC.
export function detectSources(h: HomeAssistant | undefined, id: string, previous?: NormalizedConfig): Sources {
  if (!h) return id.startsWith("select.") ? { recording_entity: id } : { snapshot_entity: id };
  const entry = h.entities?.[id];
  const attrs = h.states[id]?.attributes;
  const platform = (key: string) => h.entities?.[key]?.platform;
  const same = previous?.entity === id;
  const stream = (key: string) => supportsStream(h.states[key]) || h.entities?.[key]?.translation_key === "live_view"
    || (same && previous.live_entity === key && entityIsUnavailable(h.states[key]));
  const ring = entry?.platform === "ring";
  const select = isRingMqttEventSelect(h, id);
  const own: Sources = {};
  if (id.startsWith("select.")) own.recording_entity = id;
  else if (stream(id)) own.live_entity = id;
  else if (ring || recordingUrl(h.states[id]) || attrs?.last_video_id != null
    || (same && previous.recording_entity === id && entityIsUnavailable(h.states[id]))) own.recording_entity = id;
  else own.snapshot_entity = id;

  if (mediaPlatforms.has(entry?.platform ?? "")) {
    const profileInfo = profile(h, id);
    if (own.live_entity && profileInfo.snapshot) own.snapshot_entity = profileInfo.snapshot;
    if (profileInfo.doorbell) own.doorbell_entity = profileInfo.doorbell;
    return own;
  }
  if (!ring && !select && !["mqtt", "generic"].includes(entry?.platform ?? "")) return own;
  const related = relatedIds(h, id).filter(key => h.states[key]
    || (same && (key === previous.live_entity || key === previous.recording_entity) && key.startsWith("camera.")));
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
  // An offline Live entity with no feature flags must never become its own clip.
  const unknownRing = (key: string) => platform(key) === "ring" && entityIsUnavailable(h.states[key])
    && !stream(key) && !h.entities?.[key]?.translation_key && !recordingUrl(h.states[key])
    && h.states[key]?.attributes.last_video_id == null && !(same && previous.recording_entity === key);
  if (unknownRing(id)) return { snapshot_entity: id };
  // An unidentified offline sibling must not compete with the real clip.
  const clips = cameras.filter(key => platform(key) === "ring" && !stream(key) && !unknownRing(key));
  if (["ring", "generic"].some(provider => cameras.filter(key => platform(key) === provider && stream(key)).length > 1)
    || clips.length > 1) return own;
  own.live_entity ??= camera("ring", true) ?? camera("generic", true);
  own.recording_entity ??= clips[0] ?? mqtt;
  own.snapshot_entity ??= camera("mqtt", false);
  const ding = only(key => key.startsWith("binary_sensor.") && platform(key) === "mqtt" &&
    ("lastDingTime" in h.states[key]!.attributes || "lastDing" in h.states[key]!.attributes ||
      h.entities?.[key]?.unique_id?.endsWith("_ding") === true));
  own.doorbell_entity = only(key => {
    if (!key.startsWith("event.") || platform(key) !== "ring") return false;
    const a = h.states[key]!.attributes;
    return (h.entities?.[key]?.translation_key === "ding" || a.device_class === "doorbell"
        || (Array.isArray(a.event_types) && a.event_types.includes("ring")));
  }) ?? ding;
  if (own.recording_entity?.startsWith("select.")) {
    own.last_activity_entity = only(key => key.startsWith("binary_sensor.") && platform(key) === "mqtt" &&
      ("lastMotionTime" in h.states[key]!.attributes || "lastMotion" in h.states[key]!.attributes)) ?? ding;
  }
  return own;
}

function invalidSelect(h: HomeAssistant | undefined, id: string) {
  // A state may arrive before the registry. Event Select operations require positive identification at playback.
  return id.startsWith("select.") && !!h?.entities?.[id] && !entityIsUnavailable(h.states[id])
    && !isRingMqttEventSelect(h, id);
}

export function resolveCard(input: CardInput, h?: HomeAssistant, previous?: NormalizedConfig): NormalizedConfig {
  if (!input || typeof input !== "object" || !("entity" in input)) return normalizeConfig(input, false, h);
  const { entity, ...settings } = input;
  if (typeof entity !== "string" || !/^(camera|select)\.[a-z0-9_]+$/.test(entity)
    || invalidSelect(h, entity)) {
    throw new Error(localize(h, "editor.choose_camera"));
  }
  const sources = detectSources(h, entity, previous);
  const clip = input.recording_entity;
  if (typeof clip === "string" && invalidSelect(h, clip)) {
    throw new Error(localize(h, "editor.invalid_recording"));
  }
  // An explicit Event Select belongs to its own motion sensor, even with a different primary camera.
  if (clip !== undefined && clip !== sources.recording_entity && input.last_activity_entity === undefined) {
    sources.last_activity_entity = typeof clip === "string" && clip.startsWith("select.") && h && isRingMqttEventSelect(h, clip)
      ? detectSources(h, clip).last_activity_entity : undefined;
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
    // setConfig runs before hass is available. A select has no image of its own.
    if (input.snapshot_entity === false && input.recording_entity === false && input.live_entity === false) {
      throw new Error(localize(h, "config.no_sources"));
    }
    if (entity.startsWith("camera.") && input.snapshot_entity !== false) sources.snapshot_entity = entity;
  }
  const raw: RingViewConfig = {
    ...settings, live_entity: sources.live_entity ?? "", recording_entity: sources.recording_entity ?? "",
    snapshot_entity: sources.snapshot_entity, doorbell_entity: sources.doorbell_entity,
    last_activity_entity: sources.last_activity_entity,
  };
  if (raw.recording_entity.startsWith("select.") && !raw.last_activity_entity) raw.recording_selection = "selected";
  const config = normalizeConfig(raw, true, h);
  config.entity = entity;
  if (input.recording_entity === false) config.recordingDisabled = true;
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
  // "newest" is implicit and falls back to "selected" without activity.
  // Keep a deliberate manual choice even before automatic discovery finishes.
  if (input.recording_selection === "selected") result.recording_selection = "selected";
  return result;
}
