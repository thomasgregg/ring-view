import type { HomeAssistant, NormalizedConfig } from "../types";

// Index only dependencies for state comparisons. Never cache resolved sources,
// availability, credentials or service targets. Explicit selection stays fresh.
const dependencies = new WeakMap<object, Map<string, string[]>>();

export function deviceInputs(hass: HomeAssistant, device: string): readonly string[] {
  const registry = hass.entities;
  if (!registry) return [];
  let index = dependencies.get(registry);
  if (!index) {
    index = new Map();
    for (const entry of Object.values(registry)) {
      if (!entry.device_id) continue;
      const ids = index.get(entry.device_id);
      if (ids) ids.push(entry.entity_id);
      else index.set(entry.device_id, [entry.entity_id]);
    }
    dependencies.set(registry, index);
  }
  return index.get(device) ?? [];
}

function environmentChanged(before: HomeAssistant, after: HomeAssistant): boolean {
  return before.user?.id !== after.user?.id || before.entities !== after.entities || before.devices !== after.devices
    || before.connection !== after.connection || before.config !== after.config
    || before.language !== after.language || before.locale !== after.locale
    || before.themes !== after.themes || before.states === after.states;
}

export function viewerInputsChanged(before: HomeAssistant, after: HomeAssistant, config: NormalizedConfig): boolean {
  if (environmentChanged(before, after)) return true;
  const changed = (id: string) => before.states[id] !== after.states[id];
  const ids = [config.entity, config.history_camera, config.dashboard_stream, config.event_image_entity, config.recording_entity, config.live_entity, config.snapshot_entity,
    config.last_activity_entity, config.doorbell_entity, config.door_entity, config.door_contact_entity];
  if (ids.some(id => id && changed(id))) return true;
  const live = after.entities?.[config.history_camera || config.live_entity || config.entity || ""];
  if (live?.platform === "frigate" && live.device_id && config.event_image_entity === undefined
    && deviceInputs(after, live.device_id).some(key => key.startsWith("image.") && changed(key))) return true;
  // Include late arrivals, recording age, Event Select motion/ding siblings,
  // and the snapshot source, including when a custom activity sensor is used.
  let previousDevice: string | undefined;
  for (const id of [config.recording_entity, config.last_activity_entity, config.snapshot_entity]) {
    const entry = id && after.entities?.[id];
    if (!entry || !entry.device_id || entry.device_id === previousDevice) continue;
    // Event Select considers activity on all siblings of the configured source.
    const allActivity = config.recording_entity.startsWith("select.") && id === config.last_activity_entity;
    if (!allActivity && entry.platform !== "ring" && entry.platform !== "mqtt") continue;
    previousDevice = entry.device_id;
    if (deviceInputs(after, entry.device_id).some(changed)) return true;
  }
  return false;
}
