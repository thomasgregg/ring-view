import type {
  CameraMode,
  HassEntity,
  HomeAssistant,
  NormalizedConfig,
  PreviewFallback,
} from "../types";
import { activityTimestamp, recordingTimestampSensor } from "./activity-time";
import { entityIsUnavailable } from "./entity-validation";
import {
  recordingEventMarker,
  recordingPosterEntityId,
  recordingSourceMarker,
  recordingUrl,
} from "./recording-source";

const CAPTURE_TIMESTAMP_ATTRIBUTES = [
  "timestamp",
  "capture_timestamp",
  "captured_at",
  "recorded_at",
  "last_recording_at",
  "recording_timestamp",
] as const;

export function parseCaptureTimestamp(value: unknown): number | undefined {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return undefined;
    return value < 1_000_000_000_000 ? value * 1_000 : value;
  }
  if (typeof value !== "string" || value.trim() === "") return undefined;

  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) {
    return numeric < 1_000_000_000_000 ? numeric * 1_000 : numeric;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function captureTimestamp(entity?: HassEntity): number | undefined {
  if (!entity) return undefined;
  for (const attribute of CAPTURE_TIMESTAMP_ATTRIBUTES) {
    const parsed = parseCaptureTimestamp(entity.attributes[attribute]);
    if (parsed !== undefined) return parsed;
  }
  return undefined;
}

export function recordingMediaMarker(entity?: HassEntity): string | undefined {
  // A new signed URL for the same clip matters to playback only.
  return recordingEventMarker(entity) ?? recordingSourceMarker(entity);
}

export interface RecordingTime {
  marker: string;
  timestamp: number;
}

function supportsReadyRecordingSelection(version?: string): boolean {
  const match = /^(\d{4})\.(\d{1,2})\.(\d+)$/.exec(version ?? "");
  if (!match) return false;
  const year = Number(match[1]);
  return year > 2026 || (year === 2026 && Number(match[2]) === 12 && Number(match[3]) >= 3);
}

/** Ring's camera and timestamp sensor share a ready-event selector in Core #195890.
 * They can still arrive in separate state updates. Keep the previous pair until
 * both advance, without treating a sensor update alone as a new recording.
 */
export function previewRecordingTime(
  hass: HomeAssistant,
  config: NormalizedConfig,
  previous?: RecordingTime,
): RecordingTime | undefined {
  if (
    config.preview_source !== "newest" || !config.snapshot_entity
    || !config.recording_entity.startsWith("camera.")
    || !supportsReadyRecordingSelection(hass.config?.version)
  ) return undefined;
  const camera = hass.states[config.recording_entity];
  const marker = recordingEventMarker(camera);
  if (!marker?.startsWith("last_video_id:") || entityIsUnavailable(camera) || !recordingUrl(camera)) {
    return undefined;
  }

  const sensor = recordingTimestampSensor(hass, config.recording_entity);
  const timestamp = sensor ? activityTimestamp(hass.states[sensor]) : undefined;
  if (timestamp === undefined || timestamp <= 0 || timestamp > Date.now() + 5_000) return undefined;
  if (previous && (previous.marker === marker || previous.timestamp === timestamp)) {
    return previous;
  }
  return { marker, timestamp };
}

function previewRecordingEntityId(
  hass: HomeAssistant,
  config: NormalizedConfig,
): string {
  return recordingPosterEntityId(hass, config);
}

function freshestEntityId(
  hass: HomeAssistant,
  config: NormalizedConfig,
  latestObservedSource?: PreviewFallback,
  recordingTime?: RecordingTime,
): string {
  const recordingId = config.recording_entity;
  const snapshotId = config.snapshot_entity;
  if (!snapshotId) return previewRecordingEntityId(hass, config);

  const recording = hass.states[recordingId];
  const snapshot = hass.states[snapshotId];
  const recordingAvailable = !entityIsUnavailable(recording);
  const snapshotAvailable = !entityIsUnavailable(snapshot);
  if (recordingAvailable && !snapshotAvailable) {
    return previewRecordingEntityId(hass, config);
  }
  if (snapshotAvailable && !recordingAvailable) return snapshotId;

  if (recordingAvailable && snapshotAvailable) {
    const recordingTimestamp = captureTimestamp(recording)
      ?? (recordingTime?.marker === recordingEventMarker(recording) ? recordingTime?.timestamp : undefined);
    const snapshotTimestamp = captureTimestamp(snapshot);
    if (
      recordingTimestamp !== undefined
      && snapshotTimestamp !== undefined
    ) {
      if (recordingTimestamp !== snapshotTimestamp) {
        return snapshotTimestamp > recordingTimestamp
          ? snapshotId
          : previewRecordingEntityId(hass, config);
      }
      return config.preview_fallback === "snapshot"
        ? snapshotId
        : previewRecordingEntityId(hass, config);
    }
    if (latestObservedSource !== undefined) {
      return latestObservedSource === "snapshot"
        ? snapshotId
        : previewRecordingEntityId(hass, config);
    }
  }

  return config.preview_fallback === "snapshot"
    ? snapshotId
    : previewRecordingEntityId(hass, config);
}

export function selectPreviewEntityId(
  hass: HomeAssistant,
  config: NormalizedConfig,
  openingMode: CameraMode,
  latestObservedSource?: PreviewFallback,
  recordingTime?: RecordingTime,
): string {
  switch (config.preview_source) {
    case "live":
      return config.live_entity;
    case "snapshot":
      return config.snapshot_entity ?? previewRecordingEntityId(hass, config);
    case "newest":
      return freshestEntityId(hass, config, latestObservedSource, recordingTime);
    case "default":
      return openingMode === "live"
        ? config.live_entity
        : previewRecordingEntityId(hass, config);
    default:
      return previewRecordingEntityId(hass, config);
  }
}
