import type { HassEntity } from "../types";
import { parseTimestampValue } from "./activity-time";

const UNAVAILABLE_STATES = new Set(["unknown", "unavailable"]);
const RECENT_RING_WINDOW_MS = 12_000;
const FUTURE_CLOCK_TOLERANCE_MS = 5_000;

export function doorbellEventType(type: unknown, deviceClass: unknown): boolean {
  return type === undefined || type === "ring"
    || (deviceClass === "doorbell" && (type === "press" || type === "single_press" || type === "ding"));
}

export function isDoorbellRingTransition(
  entityId: string,
  previous: HassEntity | undefined,
  current: HassEntity | undefined,
  now = Date.now(),
): boolean {
  if (!current || UNAVAILABLE_STATES.has(current.state)) return false;

  if (!previous || UNAVAILABLE_STATES.has(previous.state)) {
    return isRecentRetainedRing(entityId, current, now);
  }

  if (entityId.startsWith("binary_sensor.")) {
    if (previous.state === "off" && current.state === "on") {
      const press = ringMqttDingTimestamp(current);
      const old = ringMqttDingTimestamp(previous);
      return hasRingMqttDingMarker(current)
        ? press !== undefined && isRecentTimestamp(press, now) && (old === undefined || press > old)
        : !current.last_updated || isRecentTimestamp(parseTimestampValue(current.last_updated), now);
    }
    if (previous.state !== "on" || current.state !== "on") return false;

    const previousDing = ringMqttDingTimestamp(previous);
    const currentDing = ringMqttDingTimestamp(current);
    if (hasRingMqttDingMarker(previous) || hasRingMqttDingMarker(current)) {
      return previousDing !== undefined
        && currentDing !== undefined
        && currentDing > previousDing && isRecentTimestamp(currentDing, now);
    }

    const previousUpdate = parseTimestampValue(previous.last_updated);
    const currentUpdate = parseTimestampValue(current.last_updated);
    return previousUpdate !== undefined
      && currentUpdate !== undefined
      && currentUpdate > previousUpdate && isRecentTimestamp(currentUpdate, now);
  }

  if (
    !entityId.startsWith("event.")
    || !doorbellEventType(current.attributes.event_type, current.attributes.device_class)
  ) {
    return false;
  }

  const previousEvent = parseTimestampValue(previous.state);
  const currentEvent = parseTimestampValue(current.state);
  if (currentEvent === undefined) return false;
  return isRecentTimestamp(currentEvent, now) && (previousEvent === undefined || currentEvent > previousEvent);
}

function isRecentRetainedRing(
  entityId: string,
  current: HassEntity,
  now: number,
): boolean {
  if (entityId.startsWith("binary_sensor.")) {
    if (current.state !== "on") return false;
    return isRecentTimestamp(ringMqttDingTimestamp(current), now);
  }

  return entityId.startsWith("event.")
    && doorbellEventType(current.attributes.event_type, current.attributes.device_class)
    && isRecentTimestamp(parseTimestampValue(current.state), now);
}

function isRecentTimestamp(timestamp: number | undefined, now: number): boolean {
  if (timestamp === undefined) return false;
  const age = now - timestamp;
  return age >= -FUTURE_CLOCK_TOLERANCE_MS && age <= RECENT_RING_WINDOW_MS;
}

function ringMqttDingTimestamp(entity: HassEntity): number | undefined {
  const candidates = [
    parseTimestampValue(entity.attributes.lastDingTime),
    parseTimestampValue(entity.attributes.lastDing),
  ].filter((value): value is number => value !== undefined);

  return candidates.length > 0 ? Math.max(...candidates) : undefined;
}

function hasRingMqttDingMarker(entity: HassEntity): boolean {
  return entity.attributes.lastDingTime !== undefined
    || entity.attributes.lastDing !== undefined;
}

export function doorbellPressedAt(entity?: HassEntity, now = Date.now()): number {
  if (!entity) return now;
  const time = entity.entity_id.startsWith("event.") ? parseTimestampValue(entity.state)
    : ringMqttDingTimestamp(entity) ?? parseTimestampValue(entity.last_updated);
  return Math.min(time ?? now, now);
}
