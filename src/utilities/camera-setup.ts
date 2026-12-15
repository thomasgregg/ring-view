import type { HomeAssistant, RingViewConfig } from "../types";
import { entityIsUnavailable, supportsStream } from "./entity-validation";
import { isRingMqttEventSelect } from "./recording-source";

export interface CameraChoices {
  ring: string[];
  mqtt: string[];
  snapshots: string[];
  streams: string[];
  ringStreams: string[];
  ringDings: string[];
  mqttDings: string[];
  motion: string[];
}

// Never match cameras across integrations by their name, area or list position.
export function cameraChoices(hass: HomeAssistant, current?: RingViewConfig): CameraChoices {
  const result: CameraChoices = {
    ring: [], mqtt: [], snapshots: [], streams: [], ringStreams: [],
    ringDings: [], mqttDings: [], motion: [],
  };
  const eventDevices = new Set<string>();
  const stills: string[] = [];
  for (const [id, entity] of Object.entries(hass.states)) {
    if (!/^(camera|select|event|binary_sensor)\./.test(id)) continue;
    const entry = hass.entities?.[id];
    const device = entry?.device_id ? hass.devices?.[entry.device_id] : undefined;
    if (entry?.disabled_by || device?.disabled_by) continue;
    const attrs = entity.attributes;
    if (id.startsWith("event.") && entry?.platform === "ring" && entity.state !== "unavailable"
      && (attrs.device_class === "doorbell" || entry.translation_key === "ding"
        || (Array.isArray(attrs.event_types) && attrs.event_types.includes("ring")))) {
      result.ringDings.push(id);
    }
    if (id.startsWith("binary_sensor.") && entry?.platform === "mqtt" && !entityIsUnavailable(entity)) {
      if ("lastDingTime" in attrs || "lastDing" in attrs || entry.unique_id?.endsWith("_ding")) {
        result.mqttDings.push(id);
      }
      if ("lastMotionTime" in attrs || "lastMotion" in attrs) result.motion.push(id);
    }
    if (isRingMqttEventSelect(hass, id)
      && ("recordingUrl" in entity.attributes || entry?.unique_id?.endsWith("_event_select")
        || entry?.original_name === "Event Select" || device?.manufacturer?.trim().toLowerCase() === "ring")) {
      // Ignore stale discoveries, but keep a configured source editable during an outage.
      if (!entityIsUnavailable(entity) || current?.recording_entity === id) result.mqtt.push(id);
      if (entry?.device_id) eventDevices.add(entry.device_id);
    }
    if (!id.startsWith("camera.")) continue;
    if (entry?.platform === "ring") {
      if (supportsStream(entity) || entry.translation_key === "live_view") {
        if (!entityIsUnavailable(entity) && supportsStream(entity)) result.ringStreams.push(id);
      } else if (entity.state !== "unavailable" || current?.recording_entity === id) {
        result.ring.push(id);
      }
    } else if (supportsStream(entity)) {
      if (!entityIsUnavailable(entity)) result.streams.push(id);
    } else if (entry?.platform === "mqtt" && (!entityIsUnavailable(entity) || current?.snapshot_entity === id)) {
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
  return result;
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

export interface PhysicalCamera {
  // Native entity picker representative, independent of the recording provider.
  picture: string;
  recording: string;
  ring?: string;
  mqtt?: string;
  ringLive?: string;
  stream?: string;
  snapshot?: string;
}

export function physicalCameras(hass: HomeAssistant, choices: CameraChoices): PhysicalCamera[] {
  const match = (id: string, ids: string[]) => pairedSource(hass, id, ids);
  // Only a matching Generic Camera is a candidate for the RTSP shortcut.
  // Other streaming entities remain available for explicit manual selection.
  const streams = choices.streams.filter(id => hass.entities?.[id]?.platform === "generic");
  const paired = new Set<string>();
  const cameras: PhysicalCamera[] = [];
  for (const recording of [...choices.ring, ...choices.mqtt]) {
    if (paired.has(recording)) continue;
    const ring = choices.ring.includes(recording) ? recording : undefined;
    const counterpart = ring && match(recording, choices.mqtt);
    // Require a one-to-one pairing in both directions. Duplicate selectors
    // must remain individually addressable through the native picker.
    const mqtt = !ring ? recording : counterpart && match(counterpart, choices.ring) === ring
      ? counterpart : undefined;
    if (mqtt) paired.add(mqtt);
    const snapshot = match(recording, choices.snapshots);
    const stream = match(recording, streams);
    const ringLive = match(recording, choices.ringStreams);
    cameras.push({
      picture: ring ?? snapshot ?? ringLive ?? stream ?? recording,
      recording, ring, mqtt, ringLive, stream, snapshot,
    });
  }
  const pictures = cameras.map(camera => camera.picture);
  for (const camera of cameras) {
    if (pictures.indexOf(camera.picture) !== pictures.lastIndexOf(camera.picture)) {
      camera.picture = camera.recording;
    }
  }
  return cameras;
}

export function cameraSetup(
  hass: HomeAssistant, choices: CameraChoices, camera: PhysicalCamera,
  recording = camera.recording,
): RingViewConfig {
  const mqtt = recording === camera.mqtt;
  const ding = pairedSource(hass, recording, choices.mqttDings);
  const activity = mqtt ? pairedSource(hass, recording, choices.motion) ?? ding : undefined;
  return {
    recording_entity: recording,
    live_entity: camera.ringLive ?? camera.stream ?? "",
    snapshot_entity: camera.snapshot,
    last_activity_entity: activity,
    recording_selection: mqtt && !activity ? "selected" : "newest",
    doorbell_entity: pairedSource(hass, recording, choices.ringDings) ?? ding,
  };
}
