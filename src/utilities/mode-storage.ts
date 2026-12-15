import type { CameraMode, NormalizedConfig } from "../types";

const PREFIX = "ring-view:mode:";

export function storageKey(config: NormalizedConfig): string {
  return `${PREFIX}${config.recording_entity}|${config.live_entity}`;
}

export function loadMode(config: NormalizedConfig): CameraMode {
  if (config.opening_view === "live" || config.opening_view === "last_recording") return config.opening_view;
  const fallback = config.opening_view === "last_used_or_live" ? "live" : "last_recording";

  try {
    const saved = window.localStorage.getItem(storageKey(config));
    return saved === "live" || saved === "last_recording"
      ? saved
      : fallback;
  } catch {
    return fallback;
  }
}

export function saveMode(config: NormalizedConfig, mode: CameraMode): void {
  if (config.opening_view !== "last_used" && config.opening_view !== "last_used_or_live") return;

  try {
    window.localStorage.setItem(storageKey(config), mode);
  } catch {
    // Storage can be unavailable in private or hardened browser contexts.
  }
}
