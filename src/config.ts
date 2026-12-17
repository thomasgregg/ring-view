import { localize, type TranslationKey } from "./localize";
import type { HomeAssistant, NormalizedConfig, RingViewConfig } from "./types";
import {
  DEFAULT_SNAPSHOT_DIRECTORY,
  normalizeSnapshotDirectory,
  snapshotDirectoryProblem,
} from "./utilities/snapshot";

export const CARD_TYPE = "custom:ring-view";
export const CARD_TAG = "ring-view";
export const CARD_NAME = "Ring View";

const DEFAULTS = {
  opening_view: "last_recording",
  recording_selection: "newest",
  fullscreen_autoplay_recording: true,
  recording_muted: false,
  live_muted: false,
  two_way_audio: false,
  talkback_provider: "auto",
  door_action: "unlock",
  door_control_visibility: "live_only",
  door_control_location: "dashboard_and_viewer",
  door_hold_to_activate: true,
  dashboard_control_layout: "overlay",
  dashboard_recording_muted: true,
  dashboard_live_muted: true,
  show_name: false,
  show_action_button_labels: true,
  show_pip_button: true,
  preview_source: "last_recording",
  preview_fallback: "last_recording",
  show_snapshot_button: false,
  snapshot_directory: DEFAULT_SNAPSHOT_DIRECTORY,
  aspect_ratio: "auto",
  fit_mode: "contain",
} as const;

const CAMERA_MODES = new Set(["last_recording", "live"]);
const RECORDING_SELECTIONS = new Set(["newest", "selected"]);
const PREVIEW_SOURCES = new Set([
  "last_recording",
  "live",
  "default",
  "snapshot",
  "newest",
  "event",
]);
const PREVIEW_FALLBACKS = new Set(["last_recording", "snapshot"]);
const ASPECT_RATIOS = new Set(["auto", "16:9", "4:3", "1:1"]);
const FIT_MODES = new Set(["cover", "contain"]);
const DOOR_ACTIONS = new Set(["unlock", "open"]);
const DOOR_CONTROL_VISIBILITIES = new Set(["live_only", "all_views"]);
const DOOR_CONTROL_LOCATIONS = new Set([
  "viewer_only",
  "dashboard_only",
  "dashboard_and_viewer",
]);
const DASHBOARD_BEHAVIORS = new Set(["open_viewer", "interactive"]);
const DASHBOARD_STARTS = new Set(["on_demand", "last_recording", "live"]);
const DOORBELL_ENTITY_DOMAINS = ["event.", "binary_sensor."];

function assertCameraEntity(
  value: unknown,
  labelKey: TranslationKey,
  hass?: HomeAssistant,
): asserts value is string {
  if (typeof value !== "string" || !/^camera\.[a-z0-9_]+$/.test(value)) {
    throw new Error(
      localize(hass, "config.entity_required", {
        label: localize(hass, labelKey),
      }),
    );
  }
}

function assertRecordingSource(value: unknown, hass?: HomeAssistant): asserts value is string {
  if (
    typeof value !== "string"
    || !/^(camera|select)\.[a-z0-9_]+$/.test(value)
  ) {
    throw new Error(localize(hass, "config.recording_source_required"));
  }
}

export function validateConfig(config: RingViewConfig, partial = false, hass?: HomeAssistant): void {
  if (!config || typeof config !== "object") {
    throw new Error(localize(hass, "config.invalid"));
  }
  if (!partial || config.recording_entity !== "") assertRecordingSource(config.recording_entity, hass);
  if (config.history_camera !== undefined) assertCameraEntity(config.history_camera, "config.live_entity", hass);
  if (config.history_source !== undefined && config.history_source !== false
    && (typeof config.history_source !== "string" || !/^media-source:\/\/[a-z0-9_]+(?:\/[^\r\n]*)?$/.test(config.history_source))) {
    throw new Error(localize(hass, "history.invalid"));
  }
  if (config.event_image_entity !== undefined && config.event_image_entity !== false
    && !/^image\.[a-z0-9_]+$/.test(config.event_image_entity)) throw new Error(localize(hass, "history.invalid"));
  if (config.dashboard_stream !== undefined && config.dashboard_stream !== "fluent")
    assertCameraEntity(config.dashboard_stream, "config.live_entity", hass);
  if (!partial || config.live_entity !== "") assertCameraEntity(config.live_entity, "config.live_entity", hass);
  if (config.name !== undefined && typeof config.name !== "string") throw new Error(localize(hass, "config.invalid"));
  for (const key of ["two_way_audio", "show_name", "show_snapshot_button", "show_pip_button",
    "show_action_button_labels", "door_hold_to_activate", "live_muted", "recording_muted",
    "dashboard_live_muted", "dashboard_recording_muted", "remember_last_mode", "autoplay_recording"] as const) {
    if (config[key] !== undefined && typeof config[key] !== "boolean") {
      throw new Error(`${key} — ${localize(hass, "config.boolean")}`);
    }
  }
  if (config.snapshot_entity !== undefined && config.snapshot_entity !== "") {
    assertCameraEntity(config.snapshot_entity, "config.snapshot_entity", hass);
  }
  if (
    config.last_activity_entity !== undefined
    && config.last_activity_entity !== ""
    && (typeof config.last_activity_entity !== "string"
      || !/^[a-z0-9_]+\.[a-z0-9_]+$/i.test(config.last_activity_entity))
  ) {
    throw new Error(localize(hass, "config.last_activity_entity"));
  }

  if (config.talkback_provider !== undefined
    && !["auto", "home_assistant", "ring_view"].includes(config.talkback_provider)) {
    throw new Error(localize(hass, "config.talkback_provider"));
  }
  if (config.opening_view !== undefined && config.opening_view !== "last_used"
    && config.opening_view !== "last_used_or_live" && !CAMERA_MODES.has(config.opening_view)) {
    throw new Error(localize(hass, "config.opening_view"));
  }
  for (const key of ["dashboard_autoplay", "fullscreen_autoplay_recording"] as const) {
    if (config[key] !== undefined && typeof config[key] !== "boolean") {
      throw new Error(localize(hass, `config.${key}`));
    }
  }
  if (config.default_mode !== undefined && !CAMERA_MODES.has(config.default_mode)) {
    throw new Error(localize(hass, "config.default_mode"));
  }
  if (
    config.recording_selection !== undefined
    && !RECORDING_SELECTIONS.has(config.recording_selection)
  ) {
    throw new Error(localize(hass, "config.recording_selection"));
  }
  if (config.preview_source !== undefined && !PREVIEW_SOURCES.has(config.preview_source)) {
    throw new Error(localize(hass, "config.preview_source"));
  }
  if (
    config.preview_fallback !== undefined
    && !PREVIEW_FALLBACKS.has(config.preview_fallback)
  ) {
    throw new Error(localize(hass, "config.preview_fallback"));
  }
  if (config.snapshot_directory !== undefined) {
    const problem = snapshotDirectoryProblem(config.snapshot_directory);
    if (problem) {
      throw new Error(
        localize(hass, `config.snapshot_directory_${problem}`),
      );
    }
  }
  if (config.aspect_ratio !== undefined && !ASPECT_RATIOS.has(config.aspect_ratio)) {
    throw new Error(localize(hass, "config.aspect_ratio"));
  }
  if (config.fit_mode !== undefined && !FIT_MODES.has(config.fit_mode)) {
    throw new Error(localize(hass, "config.fit_mode"));
  }
  if (
    config.doorbell_entity !== undefined
    && config.doorbell_entity !== ""
    && (typeof config.doorbell_entity !== "string"
      || !/^[a-z_]+\.[a-z0-9_]+$/.test(config.doorbell_entity)
      || !DOORBELL_ENTITY_DOMAINS.some((domain) =>
        config.doorbell_entity!.startsWith(domain)))
  ) {
    throw new Error(localize(hass, "config.doorbell_entity"));
  }
  if (
    config.door_entity !== undefined
    && config.door_entity !== ""
    && (typeof config.door_entity !== "string"
      || !/^lock\.[a-z0-9_]+$/.test(config.door_entity))
  ) {
    throw new Error(localize(hass, "config.door_entity"));
  }
  if (
    config.door_contact_entity !== undefined
    && config.door_contact_entity !== ""
    && (typeof config.door_contact_entity !== "string"
      || !/^binary_sensor\.[a-z0-9_]+$/.test(config.door_contact_entity))
  ) {
    throw new Error(localize(hass, "config.door_contact_entity"));
  }
  if (config.door_action !== undefined && !DOOR_ACTIONS.has(config.door_action)) {
    throw new Error(localize(hass, "config.door_action"));
  }
  if (
    config.door_control_visibility !== undefined
    && !DOOR_CONTROL_VISIBILITIES.has(config.door_control_visibility)
  ) {
    throw new Error(localize(hass, "config.door_control_visibility"));
  }
  if (
    config.door_control_location !== undefined
    && !DOOR_CONTROL_LOCATIONS.has(config.door_control_location)
  ) {
    throw new Error(localize(hass, "config.door_control_location"));
  }
  if (
    config.dashboard_behavior !== undefined
    && !DASHBOARD_BEHAVIORS.has(config.dashboard_behavior)
  ) {
    throw new Error(localize(hass, "config.dashboard_behavior"));
  }
  if (config.dashboard_start !== undefined && !DASHBOARD_STARTS.has(config.dashboard_start)) {
    throw new Error(localize(hass, "config.dashboard_start"));
  }
  if (config.dashboard_controls !== undefined && typeof config.dashboard_controls !== "boolean") {
    throw new Error(localize(hass, "config.dashboard_controls"));
  }
  if (config.dashboard_control_layout !== undefined
    && !["overlay", "toolbar", "bottom"].includes(config.dashboard_control_layout)) {
    throw new Error(localize(hass, "config.dashboard_control_layout"));
  }
  if (config.dashboard_tap_action !== undefined
    && !["fullscreen", "play"].includes(config.dashboard_tap_action)) {
    throw new Error(localize(hass, "config.dashboard_tap_action"));
  }
}

// Keep the image-only path free of a player, observers and stream listeners.
export function needsInlineViewer(config: NormalizedConfig): boolean {
  return config.dashboard_controls || config.dashboard_tap_action === "play"
    || config.dashboard_autoplay;
}

const LEGACY_KEYS = [
  "default_mode", "remember_last_mode", "autoplay_recording", "dashboard_behavior", "dashboard_start",
] as const;
const RETIRED_KEYS = new Set<string>([
  ...LEGACY_KEYS, "preview", "appearance", "viewer", "performance", "show_mode_icon",
]);

export function normalizeConfig(config: RingViewConfig, partial = false, hass?: HomeAssistant): NormalizedConfig {
  validateConfig(config, partial, hass);
  const legacyInline = config.dashboard_behavior === "interactive";
  const hasDashboardSettings = config.dashboard_controls !== undefined || config.dashboard_tap_action !== undefined;
  // Only legacy interactive cards used dashboard_start. Modern controls
  // must never activate a dormant Live start from older YAML.
  const start = legacyInline ? config.dashboard_start : undefined;
  const forcedView = start === "on_demand" ? undefined : start;
  const autoplay = config.dashboard_autoplay ?? (forcedView !== undefined);
  const preferred = config.remember_last_mode
    ? config.default_mode === "live" ? "last_used_or_live" : "last_used"
    : config.default_mode ?? DEFAULTS.opening_view;
  const opening = config.opening_view ?? (autoplay && forcedView ? forcedView : preferred);
  // A pre-migration lock with no placement was fullscreen-only.
  const modernDashboard = config.dashboard_behavior === undefined && (hasDashboardSettings
    || config.opening_view !== undefined || config.dashboard_autoplay !== undefined);
  const legacyLock = config.door_entity && !modernDashboard && LEGACY_KEYS.some(key => config[key] !== undefined);
  return {
    type: config.type ?? CARD_TYPE,
    recording_entity: config.recording_entity,
    recording_selection:
      config.recording_selection ?? DEFAULTS.recording_selection,
    live_entity: config.live_entity,
    dashboard_stream: config.dashboard_stream,
    history_camera: config.history_camera,
    history_source: config.history_source,
    event_image_entity: config.event_image_entity,
    snapshot_entity: config.snapshot_entity || undefined,
    last_activity_entity: config.last_activity_entity || undefined,
    name: config.name,
    opening_view: opening,
    dashboard_autoplay: autoplay,
    fullscreen_autoplay_recording:
      config.fullscreen_autoplay_recording ?? config.autoplay_recording ?? DEFAULTS.fullscreen_autoplay_recording,
    recording_muted: config.recording_muted ?? DEFAULTS.recording_muted,
    live_muted: config.live_muted ?? DEFAULTS.live_muted,
    two_way_audio: config.two_way_audio ?? DEFAULTS.two_way_audio,
    talkback_provider: config.talkback_provider ?? DEFAULTS.talkback_provider,
    doorbell_entity: config.doorbell_entity || undefined,
    door_entity: config.door_entity || undefined,
    door_contact_entity: config.door_contact_entity || undefined,
    door_action: config.door_action ?? DEFAULTS.door_action,
    door_control_visibility:
      config.door_control_visibility ?? DEFAULTS.door_control_visibility,
    door_control_location:
      config.door_control_location ?? (legacyLock ? "viewer_only" : DEFAULTS.door_control_location),
    door_hold_to_activate:
      config.door_hold_to_activate ?? DEFAULTS.door_hold_to_activate,
    dashboard_controls: config.dashboard_controls ?? legacyInline,
    dashboard_control_layout: config.dashboard_control_layout ?? DEFAULTS.dashboard_control_layout,
    dashboard_tap_action: config.dashboard_tap_action ?? (legacyInline ? "play" : "fullscreen"),
    dashboard_recording_muted:
      config.dashboard_recording_muted ?? DEFAULTS.dashboard_recording_muted,
    dashboard_live_muted:
      config.dashboard_live_muted ?? DEFAULTS.dashboard_live_muted,
    show_name: config.show_name ?? DEFAULTS.show_name,
    show_action_button_labels:
      config.show_action_button_labels ?? DEFAULTS.show_action_button_labels,
    show_pip_button: config.show_pip_button ?? DEFAULTS.show_pip_button,
    preview_source: legacyInline && !hasDashboardSettings ? "default" : config.preview_source ?? DEFAULTS.preview_source,
    preview_fallback: config.preview_fallback ?? DEFAULTS.preview_fallback,
    show_snapshot_button:
      config.show_snapshot_button ?? DEFAULTS.show_snapshot_button,
    snapshot_directory: normalizeSnapshotDirectory(
      config.snapshot_directory ?? DEFAULTS.snapshot_directory,
    ),
    aspect_ratio: config.aspect_ratio ?? DEFAULTS.aspect_ratio,
    fit_mode: config.fit_mode ?? DEFAULTS.fit_mode,
    grid_options: config.grid_options,
  };
}

/** Preserve Home Assistant and extension settings outside the card schema. */
export function extraConfig(config: RingViewConfig, normalized: NormalizedConfig): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).filter(([key]) =>
    !RETIRED_KEYS.has(key) && !Object.hasOwn(normalized, key)));
}

/** Always compare with a fresh card, never with the keys echoed by ha-form. */
export function compactConfig(config: NormalizedConfig): RingViewConfig {
  const { recording_entity, live_entity } = config;
  const defaults = normalizeConfig({ recording_entity, live_entity }, true);
  return Object.fromEntries(Object.entries(config).filter(([key, value]) => {
    if (key === "type" || key === "recording_entity" || key === "live_entity") return true;
    if (value === undefined || value === defaults[key as keyof NormalizedConfig]) return false;
    if (key === "recording_selection") return recording_entity.startsWith("select.");
    if (key.startsWith("door_")) return Boolean(config.door_entity);
    return true;
  })) as unknown as RingViewConfig;
}

export function aspectRatioNumber(
  ratio: NormalizedConfig["aspect_ratio"],
): number | undefined {
  switch (ratio) {
    case "16:9":
      return 16 / 9;
    case "4:3":
      return 4 / 3;
    case "1:1":
      return 1;
    default:
      return undefined;
  }
}

export function aspectRatioCss(
  ratio: NormalizedConfig["aspect_ratio"],
  mediaAspectRatio?: number,
): string {
  const detectedRatio =
    mediaAspectRatio !== undefined
      && Number.isFinite(mediaAspectRatio)
      && mediaAspectRatio > 0
      ? mediaAspectRatio
      : undefined;
  return ratio === "auto"
    ? detectedRatio?.toString() ?? "16 / 9"
    : ratio.replace(":", " / ");
}
