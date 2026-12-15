import type { HomeAssistant, RingViewConfig } from "../types";
import { findSameDeviceEntityId } from "./entity-sources";
import { entityIsUnavailable, supportsStream } from "./entity-validation";
import { isRingMqttEventSelect } from "./recording-source";

export type SetupKind = "ring" | "mqtt" | "mixed";

export interface CameraChoices {
  ring: string[];
  mqtt: string[];
  mqttCameras: string[];
  snapshots: string[];
  streams: string[];
  ringStreams: string[];
}

// Never match cameras across integrations by their name, area or list position.
export function cameraChoices(hass: HomeAssistant, current?: RingViewConfig): CameraChoices {
  const result: CameraChoices = { ring: [], mqtt: [], mqttCameras: [], snapshots: [], streams: [], ringStreams: [] };
  const eventDevices = new Set<string>();
  const stills: string[] = [];
  for (const [id, entity] of Object.entries(hass.states)) {
    if (!id.startsWith("camera.") && !id.startsWith("select.")) continue;
    const entry = hass.entities?.[id];
    const device = entry?.device_id ? hass.devices?.[entry.device_id] : undefined;
    if (entry?.disabled_by || device?.disabled_by) continue;
    if (isRingMqttEventSelect(hass, id)
      && ("recordingUrl" in entity.attributes || entry?.unique_id?.endsWith("_event_select")
        || entry?.original_name === "Event Select" || device?.manufacturer?.trim().toLowerCase() === "ring")) {
      result.mqtt.push(id);
      if (entry?.device_id) eventDevices.add(entry.device_id);
    }
    if (!id.startsWith("camera.")) continue;
    if (entry?.platform === "ring") {
      if (supportsStream(entity)) result.ringStreams.push(id);
      else if (entity.state !== "unavailable" || entry.translation_key === "last_recording") result.ring.push(id);
    } else if (supportsStream(entity)) {
      if (!entityIsUnavailable(entity)) result.streams.push(id);
    } else if (entry?.platform === "mqtt") {
      stills.push(id);
    }
  }
  // The compact registry omits original names and unique IDs. A generic
  // MQTT camera called Snapshot is insufficient evidence of Ring-MQTT.
  result.snapshots = stills.filter(id => {
    const device = hass.entities?.[id]?.device_id;
    return device && (eventDevices.has(device)
      || hass.devices?.[device]?.manufacturer?.trim().toLowerCase() === "ring");
  });
  // Events work with Ring Live in Mixed. Standalone MQTT needs its own
  // stream. An explicit RTSP mapping is evidence for this card only.
  result.mqttCameras = result.mqtt.filter(id =>
    !entityIsUnavailable(hass.states[id]) && (
      pairedSource(hass, id, result.streams)
      || (id === current?.recording_entity && result.streams.includes(current.live_entity))
    ));
  return result;
}

export function availableIntegrations(choices: CameraChoices): SetupKind[] {
  const kinds: SetupKind[] = [];
  if (choices.ring.length) kinds.push("ring");
  if (choices.mqttCameras.length) kinds.push("mqtt");
  if ((choices.ring.length && choices.snapshots.length)
    || (choices.ringStreams.length && choices.mqtt.length)) kinds.push("mixed");
  return kinds;
}

// HA may register the same physical camera separately for Ring and MQTT.
// Only trust a shared registry device or an exact hardware identifier.
export function sameCamera(hass: HomeAssistant, a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const device = (id: string) => hass.entities?.[id]?.device_id;
  if (device(a) && device(a) === device(b)) return true;
  const addresses = (id: string) => {
    const entry = hass.devices?.[device(id) ?? ""];
    const keys = [...entry?.connections ?? [], ...entry?.identifiers ?? []]
      .filter(([domain]) => ["mac", "ring", "mqtt"].includes(domain)).map(([, key]) => key);
    const unique = hass.entities?.[id]?.unique_id?.match(/^([a-f\d]{12})_/i);
    if (unique) keys.push(unique[1]!);
    return keys.map(key => key.replace(/[:-]/g, "").toLowerCase()).filter(key => /^[a-f\d]{12}$/.test(key));
  };
  const ids = addresses(a);
  return ids.length > 0 && addresses(b).some(key => ids.includes(key));
}

export function pairedSource(hass: HomeAssistant, recording: string, ids: string[]): string | undefined {
  const matches = ids.filter(id => sameCamera(hass, recording, id));
  return matches.length === 1 ? matches[0] : undefined;
}

function ringLive(hass: HomeAssistant, recording: string): string | undefined {
  return findSameDeviceEntityId(hass, recording, (id, entity, entry) =>
    id.startsWith("camera.") && entry.platform === "ring" && supportsStream(entity));
}

export function cameraSetup(
  hass: HomeAssistant, choices: CameraChoices, kind: SetupKind, recording: string,
): RingViewConfig | undefined {
  const mqtt = choices.mqtt.includes(recording);
  if ((kind === "ring" && mqtt) || (kind === "mqtt" && !mqtt)
    || !choices[mqtt ? "mqtt" : "ring"].includes(recording)) return;
  const streams = kind === "mixed" ? choices.ringStreams : choices.streams;
  const live = mqtt ? pairedSource(hass, recording, streams) : ringLive(hass, recording);
  const snapshot = kind !== "ring" ? pairedSource(hass, recording, choices.snapshots) : undefined;

  const ding = findSameDeviceEntityId(hass, recording, (id, entity, entry) => mqtt
    ? id.startsWith("binary_sensor.") && entry.platform === "mqtt"
      && ("lastDingTime" in entity.attributes || "lastDing" in entity.attributes
        || entry.unique_id?.endsWith("_ding") === true)
    : id.startsWith("event.") && entry.platform === "ring" &&
      (entity.attributes.device_class === "doorbell" || entry.translation_key === "ding"
        || (Array.isArray(entity.attributes.event_types) && entity.attributes.event_types.includes("ring"))));
  const motion = mqtt ? findSameDeviceEntityId(hass, recording, (id, entity, entry) =>
    id.startsWith("binary_sensor.") && entry.platform === "mqtt"
      && ("lastMotionTime" in entity.attributes || "lastMotion" in entity.attributes)) : undefined;
  return {
    recording_entity: recording,
    live_entity: live ?? "",
    snapshot_entity: snapshot,
    last_activity_entity: mqtt ? motion ?? ding : undefined,
    recording_selection: mqtt && !motion && !ding ? "selected" : "newest",
    doorbell_entity: ding,
  };
}
