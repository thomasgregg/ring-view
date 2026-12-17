import type { HomeAssistant, NormalizedConfig } from "../types";
import { capabilities } from "../utilities/camera-capabilities";
import { posterUrl } from "./poster-provider";

export interface MediaItem {
  title: string;
  media_content_id: string;
  media_class?: string;
  media_content_type?: string;
  can_play?: boolean;
  can_expand?: boolean;
  thumbnail?: string | null;
  children?: MediaItem[] | null;
}
export interface Recording {
  id: string;
  title: string;
  folder?: boolean;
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
  return [{ id, title: item.title || "…", folder, thumbnail, camera: camera || undefined }];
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
    : c.platform === "frigate" && c.latest ? c.images : [];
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
  const event = c.doorbell_entity && h.states[c.doorbell_entity];
  if (!event || event.attributes.event_type !== "ring" || !Number.isFinite(Date.parse(event.state))) return;
  const eventId = event.attributes.event_id;
  const anchor = h.entities?.[c.live_entity];
  const entry = h.entities?.[event.entity_id];
  if (entry?.platform !== "unifiprotect" || !anchor?.device_id || entry.device_id !== anchor.device_id
    || typeof eventId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(eventId)) return;
  const cameras = items.filter(item => item.camera && h.entities?.[item.camera]?.device_id === anchor.device_id
    && /^media-source:\/\/unifiprotect\/[\w-]+:browse:[\w-]+$/.test(item.id));
  if (cameras.length !== 1) return;
  const prefix = cameras[0]!.id.split(":browse:")[0]!;
  return { id: prefix + ":event:" + eventId, title, date: event.state,
    thumbnailId: prefix + ":eventthumb:" + eventId };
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
  const parse = (s: string) => {
    if (!/^\d{14}$/.test(s)) return NaN;
    const iso = s.replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, "$1-$2-$3T$4:$5:$6");
    const ms = Date.parse(iso + "Z");
    return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(iso) ? ms : NaN;
  };
  // Do arithmetic in camera wall time. Pass a naive datetime to HA. This
  // assumes camera and HA share a time zone. Cross-DST clips need care.
  const instant = parse(file[5]!) + Math.floor(position) * 1000;
  if (!(instant < parse(file[6]!))) return;
  return { camera: channel.camera, timestamp: new Date(instant).toISOString().slice(0,19) };
}
