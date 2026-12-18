import type { HomeAssistant, NormalizedConfig } from "../types";
import { localize } from "../localize";
import { capabilities } from "../utilities/camera-capabilities";
import { fileTime, mediaTiming, type MediaTiming } from "./history-timing";
import { posterUrl } from "./poster-provider";

export { fileTime };

export interface MediaItem {
  title: string;
  media_content_id: string;
  media_class?: string;
  media_content_type?: string;
  can_play?: boolean;
  can_expand?: boolean;
  thumbnail?: string | null;
  children?: MediaItem[] | null;
  // Optional media-source extensions. Core's BrowseMedia has no universal timing fields.
  start_time?: number | string;
  end_time?: number | string | null;
  duration?: number;
  frigate?: { event?: { start_time?: number; end_time?: number | null } };
}
export interface Recording {
  id: string;
  title: string;
  folder?: boolean;
  video?: boolean;
  started?: number;
  timing?: MediaTiming;
  ongoing?: boolean;
  thumbnail?: string;
  image?: string;
  date?: string;
  camera?: string;
}
export type Playback = { url: string; kind: "hls" | "image" | "video" };

export function mediaUrl(h: HomeAssistant, raw?: string | null) {
  if (!raw || typeof raw !== "string" || /[\\\u0000-\u001f]/.test(raw)) return;
  try {
    const base = new URL(h.hassUrl("/"), location.href);
    const url = new URL(raw, base);
    if (!/^https?:$/.test(url.protocol) || url.origin !== base.origin || url.username || url.password) return;
    return url.href;
  } catch { return; }
}

export function asRecording(h: HomeAssistant, item: MediaItem, domain: string): Recording[] {
  const id = item.media_content_id;
  if (!id || typeof id !== "string" || id.split("/")[2] !== domain || !id.startsWith("media-source://")) return [];
  const folder = !!item.can_expand;
  if (!folder && (!item.can_play || !(/^(video|image|movie|tvshow|episode)$/.test(item.media_class ?? "")
    || /^(video\/|image\/|application\/(x-mpegurl|vnd.apple.mpegurl))/i.test(item.media_content_type ?? "")))) return [];
  const thumbnail = mediaUrl(h, item.thumbnail);
  const camera = thumbnail && new URL(thumbnail).pathname.match(/^\/api\/camera_proxy\/(camera\.[a-z0-9_]+)$/)?.[1];
  const event = domain === "frigate" ? item.frigate?.event : undefined;
  const video = !folder && item.media_class !== "image"
    && !/^image\//i.test(item.media_content_type ?? "");
  return [{
    id, title: item.title || "…", folder, thumbnail, camera: camera || undefined,
    ...(video ? { video, timing: mediaTiming(item, domain) } : {}),
    ...(event ? { started: event.start_time, ongoing: event.end_time === null } : {}),
  }];
}

export async function browse(h: HomeAssistant, id: string): Promise<Recording[]> {
  const response = await h.callWS<MediaItem>({ type: "media_source/browse_media", media_content_id: id });
  if (!response || !("children" in response)) throw new Error("Missing media directory");
  const domain = id.split("/")[2]!;
  return (response.children ?? []).flatMap(item => asRecording(h, item, domain));
}

export async function resolve(h: HomeAssistant, item: Recording): Promise<Playback> {
  if (item.image) return { url: item.image, kind: "image" };
  const result = await h.callWS<{ url: string; mime_type: string }>({
    type: "media_source/resolve_media", media_content_id: item.id,
  });
  const url = mediaUrl(h, result.url);
  if (!url) throw new Error("Expected Home Assistant media");
  const type = result.mime_type?.toLowerCase() || "";
  if (type.includes("mpegurl") || /\.m3u8$/i.test(new URL(url).pathname)) return { url, kind: "hls" };
  if (type.startsWith("image/")) return { url, kind: "image" };
  if (!type.startsWith("video/")) throw new Error("Unsupported media");
  return { url, kind: "video" };
}

export function objectImages(h: HomeAssistant, config: NormalizedConfig): Recording[] {
  const c = capabilities(h, config);
  if (config.event_image_entity === false) return [];
  const ids = config.event_image_entity ? [config.event_image_entity]
    : c.archive.platform === "frigate" && c.archive.latest ? c.archive.images : [];
  return ids.flatMap(id => {
    const state = h.states[id];
    if (!state || ["unavailable", "unknown"].includes(state.state)) return [];
    const url = mediaUrl(h, posterUrl(h, state, id));
    return url ? [{ id, title: state.attributes.friendly_name || id, thumbnail: url, image: url,
      date: Number.isFinite(Date.parse(state.state)) ? state.state : undefined }] : [];
  }).sort((a,b) => (Date.parse(b.date ?? "") || 0) - (Date.parse(a.date ?? "") || 0));
}

// Only offer a direct event if HA identifies the camera on this Protect
// console. Do not mix a ring event with another console or a custom folder.
export function protectRing(h: HomeAssistant, c: NormalizedConfig, items: Recording[], title: string) {
  const { historyId, archive } = capabilities(h, c);
  const eventKey = c.history_camera && historyId !== c.live_entity ? archive.doorbell : c.doorbell_entity;
  const event = eventKey && h.states[eventKey];
  if (!event || event.attributes.event_type !== "ring" || !Number.isFinite(Date.parse(event.state))) return;
  const eventId = event.attributes.event_id;
  const anchor = h.entities?.[historyId];
  const entry = h.entities?.[event.entity_id];
  if (entry?.platform !== "unifiprotect" || !anchor?.device_id || entry.device_id !== anchor.device_id
    || typeof eventId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(eventId)) return;
  const cameras = items.filter(item => item.camera && h.entities?.[item.camera]?.device_id === anchor.device_id
    && /^media-source:\/\/unifiprotect\/[\w-]+:browse:[\w-]+$/.test(item.id));
  if (cameras.length !== 1) return;
  const prefix = cameras[0]!.id.split(":browse:")[0]!;
  return { video: true, id: prefix + ":event:" + eventId, title, date: event.state,
    thumbnailId: prefix + ":eventthumb:" + eventId };
}

// Frigate exposes the recorder and exact camera key on its HA entity.
// Scope only known root folders returned by that recorder. Keep unknown
// layouts browsable and never guess a camera from its display name.
export function frigateFolders(h: HomeAssistant, id: string, items: Recording[]) {
  const { client_id: client, camera_name: name } = h.states[id]?.attributes ?? {};
  const roots = items.map(item => item.folder && item.id.match(
    /^media-source:\/\/frigate\/([^/]+)\/(?:event-search\/(clips|snapshots)|(recordings))\/*$/,
  ) || undefined);
  const sources = [...new Set(roots.flatMap(m => m ? [m[1]] : []))];
  const scoped = typeof name === "string" && /^[a-zA-Z0-9_-]+$/.test(name)
    && typeof client === "string" && sources.includes(client) && roots.every(Boolean);
  return { scoped, items: items.flatMap((item, index) => {
    const match = roots[index];
    if (!match) return [item];
    const [, server, events] = match;
    if (scoped && server !== client) return [];
    const key = events === "clips" ? "history.clips" : events === "snapshots" ? "history.snapshots" : "history.recordings";
    const suffix = !scoped && sources.length > 1
      ? " · " + localize(h, "history.recorder") + " " + (sources.indexOf(server) + 1) : "";
    const title = localize(h, key) + suffix;
    if (!scoped) return [{ ...item, title }];
    const base = item.id.replace(/\/+$/, "");
    const path = events ? "/." + name + "///" + name + "//" : "/" + name + "//";
    return [{ ...item, title, id: base + path }];
  }) };
}

export function cameraFolder(h: HomeAssistant, config: NormalizedConfig, items: Recording[]) {
  const { historyId, archive } = capabilities(h, config);
  const reolink = archive.platform === "reolink";
  if (!reolink && archive.platform !== "unifiprotect") return;
  const matches = items.filter(item => {
    if (!item.folder || !item.camera || !archive.related.includes(item.camera)) return false;
    if (reolink) return /^media-source:\/\/reolink\/CAM\|[^|]+\|\d+$/.test(item.id)
      && (item.camera === historyId || archive.oneLens);
    return /^media-source:\/\/unifiprotect\/[\w-]+:browse:(?!all$)[\w-]+$/.test(item.id);
  });
  return matches.length === 1 ? matches[0] : undefined;
}

// Archive days are calendar dates in the camera's clock, not UTC instants.
export function reolinkDay(item: Recording) {
  if (!item.folder || !item.id.startsWith("media-source://reolink/DAY|")) return NaN;
  const date = item.id.split("|").slice(4);
  if (date.length !== 3 || !/^\d{4}$/.test(date[0]!) || date.slice(1).some(d => !/^\d{1,2}$/.test(d))) return NaN;
  return fileTime(date.map(d => d.padStart(2, "0")).join("") + "000000");
}

// Reolink identifiers contain the camera's local wall clock, without an
// offset. Test the offsets on both sides of a clock change and accept only
// an unambiguous round trip in the HA installation's time zone.
function reolinkStart(wall: number, zone: string): number | undefined {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    const localClock = (ms: number) => {
      const parts = Object.fromEntries(formatter.formatToParts(ms).map(p => [p.type, Number(p.value)]));
      return Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
    };
    const candidates = new Set<number>();
    for (const sample of [wall - 86400000, wall + 86400000]) {
      const instant = wall - (localClock(sample) - sample);
      if (localClock(instant) === wall) candidates.add(instant);
    }
    if (candidates.size === 1) return candidates.values().next().value;
  } catch { /* Missing or unsupported installation time zone. */ }
}

const clipTimes = new WeakMap<Recording, { zone: string; time?: number }>();

export function archiveStart(clip: Recording, zone?: string): number | undefined {
  if (clip.id.startsWith("media-source://frigate/")) {
    const seconds = clip.started;
    if (seconds && seconds > 0 && Number.isFinite(new Date(seconds * 1000).getTime())) return seconds * 1000;
    return;
  }
  if (!zone || !clip.id.startsWith("media-source://reolink/FILE|")) return;
  const cached = clipTimes.get(clip);
  if (cached?.zone === zone) return cached.time;
  const file = clip.id.split("|");
  if (file.length !== 7) return;
  const start = fileTime(file[5]!);
  if (!(start < fileTime(file[6]!))) return;
  const time = reolinkStart(start, zone);
  clipTimes.set(clip, { zone, time });
  return time;
}

// Only a FILE reached via the exact Reolink channel advertised by HA has
// a trustworthy camera and start time. Never use motion time as clip start.
export function pastFrame(h: HomeAssistant, item: Recording, path: Recording[], position: number) {
  const file = item.id.split("|");
  const channel = path.find(i => i.id.startsWith("media-source://reolink/CAM|"));
  if (file.length !== 7 || file[0] !== "media-source://reolink/FILE" || !channel?.camera
    || h.entities?.[channel.camera]?.platform !== "reolink"
    || channel.id !== "media-source://reolink/CAM|" + file[1] + "|" + file[2]
    || !Number.isFinite(position) || position < 0) return;
  // Do arithmetic in camera wall time. Pass a naive datetime to HA. This
  // assumes camera and HA share a time zone. Cross-DST clips need care.
  const instant = fileTime(file[5]!) + Math.floor(position) * 1000;
  if (!(instant < fileTime(file[6]!))) return;
  return { camera: channel.camera, timestamp: new Date(instant).toISOString().slice(0,19) };
}
