import type { HomeAssistant, NormalizedConfig } from "../types";
import { entityIsUnavailable, friendlyName } from "./entity-validation";
import {
  findSameDeviceEntityId,
  resolveEntitySource,
} from "./entity-sources";
import { captureTimestamp } from "./preview-selection";

export const DEFAULT_SNAPSHOT_DIRECTORY = "/media/ring-view";

export type SnapshotDirectoryProblem =
  | "required"
  | "absolute"
  | "root"
  | "unsafe";

export type SnapshotDirectoryWarning = "public" | "custom";

export function normalizeSnapshotDirectory(value: string): string {
  const trimmed = value.trim().replace(/\/{2,}/g, "/");
  return trimmed.length > 1 ? trimmed.replace(/\/+$/, "") : trimmed;
}

export function snapshotDirectoryProblem(
  value: unknown,
): SnapshotDirectoryProblem | undefined {
  if (typeof value !== "string" || value.trim() === "") return "required";
  const normalized = normalizeSnapshotDirectory(value);
  if (!normalized.startsWith("/")) return "absolute";
  if (normalized === "/") return "root";
  if (
    /[\u0000-\u001f\u007f]/.test(normalized)
    || normalized.includes("{{")
    || normalized.includes("}}")
    || normalized.split("/").some((part) => part === "." || part === "..")
  ) {
    return "unsafe";
  }
  return undefined;
}

export function snapshotDirectoryWarning(
  value: string,
): SnapshotDirectoryWarning | undefined {
  const normalized = normalizeSnapshotDirectory(value);
  if (
    normalized === "/config/www"
    || normalized.startsWith("/config/www/")
  ) {
    return "public";
  }
  if (normalized === "/media" || normalized.startsWith("/media/")) {
    return undefined;
  }
  return "custom";
}

export function selectSnapshotEntityId(
  hass: HomeAssistant,
  config: NormalizedConfig,
): string | undefined {
  if (config.snapshotDisabled) return undefined;
  if (
    config.snapshot_entity
    && !entityIsUnavailable(hass.states[config.snapshot_entity])
  ) {
    return config.snapshot_entity;
  }
  return entityIsUnavailable(hass.states[config.live_entity])
    ? undefined
    : config.live_entity;
}

export function snapshotCaptureMarker(
  hass: HomeAssistant,
  entityId: string,
): number | undefined {
  return captureTimestamp(hass.states[entityId]);
}

/** Never infer an action from the number of buttons on a device. */
export function findRingMqttSnapshotButton(
  hass: HomeAssistant,
  snapshotEntityId: string,
): string | undefined {
  if (!isRingMqttSnapshotSource(hass, snapshotEntityId)) return undefined;
  return findSameDeviceEntityId(hass, snapshotEntityId, (id, entity, entry) =>
    id.startsWith("button.") && entry.platform === "mqtt" && entity.state !== "unavailable"
    && (entry.unique_id ? entry.unique_id.endsWith("_take_snapshot")
      : entry.original_name ? entry.original_name === "Take Snapshot" : id.endsWith("_take_snapshot")));
}

/** Find the device snapshot camera associated with another Ring-MQTT entity. */
export function findRingMqttSnapshotCamera(
  hass: HomeAssistant,
  anchorEntityId: string,
): string | undefined {
  if (
    resolveEntitySource(hass, "snapshot", anchorEntityId).provider !== "mqtt"
  ) {
    return undefined;
  }

  const exact = findSameDeviceEntityId(
    hass,
    anchorEntityId,
    (entityId, _entity, registry) =>
      entityId.startsWith("camera.")
      && registry.platform === "mqtt"
      && (registry.unique_id?.endsWith("_snapshot") === true
        || registry.original_name === "Snapshot"),
  );
  if (exact) return exact;

  return findSameDeviceEntityId(
    hass,
    anchorEntityId,
    (entityId, _entity, registry) =>
      entityId.startsWith("camera.") && registry.platform === "mqtt",
  );
}

export function isRingMqttSnapshotSource(
  hass: HomeAssistant,
  snapshotEntityId: string,
): boolean {
  const entry = hass.entities?.[snapshotEntityId];
  if (entry?.platform !== "mqtt" || !entry.device_id) return false;
  return hass.devices?.[entry.device_id]?.manufacturer?.trim().toLowerCase() === "ring"
    || /^[a-f\d]{12}_snapshot$/i.test(entry.unique_id ?? "")
    || !!findSameDeviceEntityId(hass, snapshotEntityId, (id, state, registry) =>
      id.startsWith("select.") && registry.platform === "mqtt"
        && ("recordingUrl" in state.attributes || !!registry.unique_id?.endsWith("_event_select")));
}

export function snapshotCameraSlug(
  hass: HomeAssistant,
  config: NormalizedConfig,
): string {
  const id = config.live_entity || config.recording_entity;
  const source = config.name
    || friendlyName(hass.states[id], id.split(".", 2)[1] || "ring-camera");
  const ascii = source
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return ascii
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    || "ring-camera";
}

function timestampPart(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  return parts.find((part) => part.type === type)?.value ?? "00";
}

export function formatSnapshotTimestamp(
  date: Date,
  timeZone?: string,
): string {
  const safeDate = Number.isFinite(date.getTime()) ? date : new Date(0);
  const options: Intl.DateTimeFormatOptions = {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", options).formatToParts(safeDate);
  } catch {
    delete options.timeZone;
    parts = new Intl.DateTimeFormat("en-CA", options).formatToParts(safeDate);
  }
  const milliseconds = String(safeDate.getMilliseconds()).padStart(3, "0");
  return [
    `${timestampPart(parts, "year")}-${timestampPart(parts, "month")}-${timestampPart(parts, "day")}`,
    `${timestampPart(parts, "hour")}-${timestampPart(parts, "minute")}-${timestampPart(parts, "second")}-${milliseconds}`,
  ].join("_");
}

export function buildSnapshotFilename(
  hass: HomeAssistant,
  config: NormalizedConfig,
  date = new Date(),
): string {
  const directory = normalizeSnapshotDirectory(config.snapshot_directory);
  const timestamp = formatSnapshotTimestamp(date, hass.config?.time_zone);
  return `${directory}/${snapshotCameraSlug(hass, config)}_${timestamp}.jpg`;
}

// The local media API accepts a media source ID, never a filesystem path.
// Only map HA's conventional /media root. Do not silently redirect custom paths.
export function recordingMediaFolder(directory: string): string | undefined {
  const path = normalizeSnapshotDirectory(directory);
  if (snapshotDirectoryProblem(path) || !/^\/media(?:\/|$)/.test(path)
    || /[?#%\\]|\/\//.test(path)) return;
  return "media-source://media_source/local" + path.slice("/media".length);
}

export async function uploadRecordingFrame(
  hass: HomeAssistant, folder: string, image: Blob, filename: string, signal: AbortSignal,
): Promise<void> {
  if (!hass.fetchWithAuth || hass.user?.is_admin !== true) throw new Error("Permission denied");
  const body = new FormData();
  body.append("media_content_id", folder);
  body.append("file", image, filename);
  const response = await hass.fetchWithAuth("/api/media_source/local_source/upload", {
    method: "POST", body, signal,
  });
  if ([401, 403].includes(response.status)) throw new Error("Permission denied");
  if (!response.ok || !(await response.json())?.media_content_id) throw new Error("Cannot write image to file");
}
