import type { HomeAssistant, RingViewConfig } from "../types";
import { findSameDeviceEntityId } from "./entity-sources";
import { supportsStream } from "./entity-validation";
import { isRingMqttEventSelect } from "./recording-source";
import { findRingMqttSnapshotCamera } from "./snapshot";

export type SetupKind = "ring" | "mqtt" | "mixed";

export interface CameraChoices {
  ring: string[];
  mqtt: string[];
  snapshots: string[];
  streams: string[];
}

// Never match cameras across integrations by their name, area or list position.
export function cameraChoices(hass: HomeAssistant): CameraChoices {
  const result: CameraChoices = { ring: [], mqtt: [], snapshots: [], streams: [] };
  for (const [id, entity] of Object.entries(hass.states)) {
    const entry = hass.entities?.[id];
    if (entry?.disabled_by) continue;
    if (isRingMqttEventSelect(hass, id)) {
      result.mqtt.push(id);
      const snapshot = findRingMqttSnapshotCamera(hass, id);
      if (snapshot && !result.snapshots.includes(snapshot)) result.snapshots.push(snapshot);
    }
    if (!id.startsWith("camera.")) continue;
    if (entry?.platform === "ring") {
      if (!supportsStream(entity) && entry.device_id && ringLive(hass, id)) result.ring.push(id);
    } else if (supportsStream(entity)) {
      result.streams.push(id);
    } else if (entry?.platform === "mqtt" && !result.snapshots.includes(id)
      && (entry.unique_id?.endsWith("_snapshot") || entry.original_name === "Snapshot")) {
      result.snapshots.push(id);
    }
  }
  return result;
}

function ringLive(hass: HomeAssistant, recording: string): string | undefined {
  return findSameDeviceEntityId(hass, recording, (id, entity, entry) =>
    id.startsWith("camera.") && entry.platform === "ring" && supportsStream(entity));
}

export function cameraSetup(
  hass: HomeAssistant, choices: CameraChoices, kind: SetupKind, recording: string, extra?: string,
): RingViewConfig | undefined {
  const mqtt = kind === "mqtt";
  if (!choices[mqtt ? "mqtt" : "ring"].includes(recording)) return;
  const live = mqtt ? extra && choices.streams.includes(extra) && extra : ringLive(hass, recording);
  if (!live || (kind === "mixed" && (!extra || !choices.snapshots.includes(extra)))) return;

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
    live_entity: live,
    snapshot_entity: mqtt ? findRingMqttSnapshotCamera(hass, recording)
      : kind === "mixed" ? extra : undefined,
    last_activity_entity: mqtt ? motion ?? ding : undefined,
    recording_selection: mqtt && !motion && !ding ? "selected" : "newest",
    doorbell_entity: ding,
  };
}
