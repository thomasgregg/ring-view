import { deviceInputs } from "./viewer-inputs";
import type { HomeAssistant, NormalizedConfig } from "../types";
import { entityIsUnavailable, supportsRingTalkback, supportsStream } from "./entity-validation";

export type Support = "yes" | "no" | "unknown" | "offline";
export const mediaPlatforms = new Set(["reolink", "unifiprotect", "frigate"]);

// Group only enabled entities from one integration on one device. Never pair
// NVR channels by display name, entity ID prefixes or a recorder's MAC.
function siblings(h: HomeAssistant, id: string) {
  const entries = h.entities;
  const device = entries?.[id]?.device_id;
  if (!entries || entries[id]?.disabled_by || !device || h.devices?.[device]?.disabled_by) return [];
  return deviceInputs(h, device).filter(k => !entries[k]?.disabled_by
    && entries[k]?.platform === entries[id]?.platform);
}

export function profile(h: HomeAssistant, id: string) {
  const platform = h.entities?.[id]?.platform ?? "";
  const related = mediaPlatforms.has(platform) ? siblings(h, id) : [];
  const keys = related.filter(k => !!h.states[k]);
  const tag = (k: string) => h.entities?.[k]?.translation_key ?? "";
  const cameras = related.filter(k => k.startsWith("camera."));
  const streams = cameras.filter(k => supportsStream(h.states[k]));
  const images = keys.filter(k => k.startsWith("image.") && platform === "frigate");
  const unique = (items: string[]) => items.length === 1 ? items[0] : undefined;
  const reolink = platform === "reolink";
  const protect = platform === "unifiprotect";
  const mainLens = /^(main|sub|ext)$/.test(tag(id));
  // A dual-lens camera or duplicate resolution on a recorder is ambiguous.
  const oneLens = reolink && mainLens && cameras.every(k =>
    /^(main|sub|ext|snapshots_main|snapshots_sub)$/.test(tag(k))) &&
    new Set(cameras.map(tag)).size === cameras.length;
  const snapshot = oneLens ? ["snapshots_main", "snapshots_sub"]
    .map(t => keys.find(k => k.startsWith("camera.") && tag(k) === t)).find(Boolean) : undefined;
  const doorbell = unique(keys.filter(k => {
    const a = h.states[k]!.attributes;
    if (reolink) return (oneLens || cameras.length === 1) && k.startsWith("binary_sensor.") && tag(k) === "visitor";
    return protect && k.startsWith("event.") && a.device_class === "doorbell"
      && Array.isArray(a.event_types) && a.event_types.includes("ring");
  }));
  const time = (k: string) => Date.parse(h.states[k]?.state ?? "") || 0;
  const latest = images.filter(k => !!h.states[k]?.attributes.entity_picture
    && time(k) > 0 && !entityIsUnavailable(h.states[k])).sort((a,b) => time(b) - time(a))[0];
  return { platform, oneLens, related, streams, images, snapshot, doorbell,
    latest: cameras.length === 1 && cameras[0] === id ? latest : undefined,
    fluent: oneLens ? streams.find(k => tag(k) === "sub") : undefined };
}

// Only share concurrent metadata requests. A later camera session must
// negotiate again after a Labs change or reconnect.
const pending = new WeakMap<object, Map<string, Promise<boolean | undefined>>>();
export function nativeTalk(h: HomeAssistant, id: string) {
  const scope = h.connection ?? h.states[id] ?? h;
  const calls = pending.get(scope) ?? new Map<string, Promise<boolean | undefined>>();
  pending.set(scope, calls);
  let request = calls.get(id);
  if (!request) {
    request = h.callWS<{ two_way_audio?: boolean; frontend_stream_types?: string[] }>(
      { type: "camera/capabilities", entity_id: id },
    ).then(c => typeof c?.two_way_audio !== "boolean" ? undefined
      : c.two_way_audio && Array.isArray(c.frontend_stream_types) && c.frontend_stream_types.includes("web_rtc"))
      .finally(() => calls.delete(id));
    calls.set(id, request);
  }
  return request;
}

// Editor and preview only. Never opens a stream or acquires a microphone.
export class TalkProbe {
  private scope?: object;
  private id?: string;
  private answer?: boolean;

  read(h: HomeAssistant, config: NormalizedConfig, host: { requestUpdate(): void }) {
    const id = config.live_entity;
    if (!id || !mediaPlatforms.has(h.entities?.[id]?.platform ?? "") || entityIsUnavailable(h.states[id])) {
      this.id = undefined;
      return;
    }
    const scope = h.connection ?? h.entities;
    if (this.scope !== scope || this.id !== id) {
      this.scope = scope;
      this.id = id;
      this.answer = undefined;
      void nativeTalk(h, id).then(answer => {
        if (this.id !== id || this.scope !== scope || answer === undefined) return;
        this.answer = answer;
        host.requestUpdate();
      }).catch(() => {});
    }
    return this.answer;
  }
}

export function capabilities(h: HomeAssistant, config: NormalizedConfig, native?: boolean) {
  const id = config.live_entity || config.entity || config.recording_entity || "";
  const info = profile(h, id);
  const state = (key?: string): Support => !key ? "no"
    : !h.states[key] ? "unknown" : entityIsUnavailable(h.states[key]) ? "offline" : "yes";
  const live = state(config.live_entity);
  const fallback = config.talkback_provider !== "home_assistant" && supportsRingTalkback(h, id);
  const talk: Support = live !== "yes" ? live : fallback ? "yes"
    : config.talkback_provider === "ring_view" ? "no" : native === undefined ? "unknown" : native ? "yes" : "no";
  const historyId = config.history_camera || id;
  const archive = historyId === id ? info : profile(h, historyId);
  // The history shortcut and Last recording share a camera but are independent controls.
  const archiveRoot = mediaPlatforms.has(archive.platform) && h.config?.components?.includes("media_source") !== false
    ? "media-source://" + archive.platform : undefined;
  const history = config.history_source === false ? undefined : config.history_source || archiveRoot;
  const image = config.event_image_entity === false ? undefined : config.event_image_entity || archive.latest;
  return { ...info, historyId, archive, archiveRoot, live, talk, history, image, recording: state(config.recording_entity),
    snapshot: state(config.snapshotDisabled ? undefined : config.snapshot_entity || config.live_entity),
    doorbell: config.doorbell_entity && h.states[config.doorbell_entity]?.state === "unknown"
      ? "yes" as const : state(config.doorbell_entity) };
}

// Keep the selected camera as the identity of the card. Only use a different
// stream after explicit selection, and never move locks or microphones to it.
export function dashboardConfig(h: HomeAssistant, config: NormalizedConfig) {
  if (!config.dashboard_stream || !config.live_entity || config.door_entity || config.two_way_audio) return config;
  const stream = config.dashboard_stream === "fluent" ? profile(h, config.live_entity).fluent : config.dashboard_stream;
  if (!stream || !stream.startsWith("camera.") || stream === config.live_entity
    || !supportsStream(h.states[stream]) || entityIsUnavailable(h.states[stream])) return config;
  const entry = h.entities?.[stream];
  if (entry?.disabled_by || (entry?.device_id && h.devices?.[entry.device_id]?.disabled_by)) return config;
  return { ...config, live_entity: stream, history_camera: config.history_camera || config.live_entity,
    snapshot_entity: config.snapshot_entity || config.live_entity };
}
