import { html, type ReactiveControllerHost } from "lit";
import { ref } from "lit/directives/ref.js";
import type { HomeAssistant, NormalizedConfig } from "../types";
import { capabilities } from "../utilities/camera-capabilities";
import { browse, cameraFolder, fileTime, frigateFolders, resolve, type Recording } from "./history";
import { ensureNativeCameraAvailable } from "./native-camera-adapter";

export async function preparePlayback(h: HomeAssistant, item: Recording) {
  const media = await resolve(h, item);
  if (media.kind === "hls" && !customElements.get("ha-hls-player")) {
    await ensureNativeCameraAvailable();
    if (!customElements.get("ha-hls-player") && !document.createElement("video").canPlayType("application/vnd.apple.mpegurl")) {
      throw new Error("HLS unavailable");
    }
  }
  return media;
}

// The HA player can report empty streams for playlists without codec metadata.
// Wait for its render before treating this as a failure. Never display the
// native retry banner above a full-height video underneath our own controls.
export function archiveHls(url: string, muted: boolean, ready: boolean, loaded: () => void, failed: () => void) {
  let abort: AbortController | undefined;
  const bind = (node?: Element) => {
    abort?.abort();
    if (!node) return;
    abort = new AbortController();
    node.shadowRoot?.addEventListener("error", event => {
      if (node.isConnected && event.target instanceof HTMLVideoElement) failed();
    }, { capture: true, signal: abort.signal });
  };
  const streams = async (event: CustomEvent<{ hasAudio: boolean; hasVideo: boolean }>) => {
    const player = event.currentTarget as HTMLElement & { updateComplete?: Promise<unknown> };
    if (event.detail?.hasVideo || event.detail?.hasAudio) return;
    await player.updateComplete;
    if (player.isConnected && player.shadowRoot?.querySelector("ha-alert")) failed();
  };
  return html`<ha-hls-player ${ref(bind)} class="archive-hls" .url=${url} .muted=${muted}
    style=${ready ? "" : "visibility:hidden"} ?controls=${ready} fit-mode="contain" playsinline autoplay
    @streams=${streams} @load=${loaded} @error=${failed}></ha-hls-player>`;
}

const reolink = "media-source://reolink/";

// A default is safe only within a channel already matched by HA. Keep every
// other advertised lens available for manual browsing.
export function resolutions(channel: Recording, items: Recording[], tag?: string) {
  const match = channel.id.match(/^media-source:\/\/reolink\/CAM\|([^|]+)\|(\d+)$/);
  if (!match) return;
  const prefix = reolink + "RES|" + match[1] + "|" + match[2] + "|";
  const choices = items.filter(i => i.folder && i.id.startsWith(prefix));
  const order = tag === "sub" || tag === "snapshots_sub" || !tag ? ["sub", "main"] : ["main", "sub"];
  const preferred = order.map(name => choices.find(item => item.id === prefix + name)).find(Boolean);
  return preferred ? { choices, preferred } : undefined;
}

// Only change quality for the same recorder, channel, lens and exact time
// interval. Never use a similar file name, the next event or another day.
export async function retryRecording(h: HomeAssistant, item: Recording, current: () => boolean) {
  const [type, entry, channel, stream, , start, end] = item.id.split("|");
  if (type !== reolink + "FILE" || !entry || !channel || (stream !== "sub" && stream !== "main")
    || !start || !end || !(fileTime(start) < fileTime(end))) return item;
  const camera = reolink + "CAM|" + entry + "|" + channel;
  const other = stream === "sub" ? "main" : "sub";
  const key = entry + "|" + channel + "|" + other + "|";
  try {
    const folders = await browse(h, camera);
    const res = folders.find(i => i.folder && i.id === reolink + "RES|" + key.slice(0, -1));
    if (!res || !current()) return item;
    const days = await browse(h, res.id);
    const day = days.find(i => i.folder && i.id.startsWith(reolink + "DAY|" + key)
      && i.id.split("|").slice(4).map(n => n.padStart(2, "0")).join("") === start.slice(0, 8));
    if (!day || !current()) return item;
    const matches = (await browse(h, day.id)).filter(i => i.video && i.id.startsWith(reolink + "FILE|" + key)
      && i.id.split("|").length === 7 && i.id.endsWith("|" + start + "|" + end));
    if (matches.length === 1) return matches[0]!;
  } catch { /* Retry the original recording with a fresh playback URL. */ }
  return item;
}

// A direct clip or an explicit opt-out takes precedence. An arbitrary media
// folder may mix cameras, so it is only for browsing.
export function archiveSource(h: HomeAssistant, c: NormalizedConfig) {
  if (!c.live_entity || c.recording_entity || c.recordingDisabled || typeof c.history_source === "string") return;
  const { archiveRoot: history, historyId, archive } = capabilities(h, c);
  if (!history || !h.states[historyId] || !archive.related.includes(historyId)) return;
  return { history, historyId, archive };
}

type Browse = (id: string) => Promise<Recording[]>;
async function reolinkLatest(list: Browse, channel: Recording, tag?: string) {
  const [, entry, number] = channel.id.split("|");
  const prefix = "media-source://reolink/";
  const matches = (kind: string) => prefix + kind + "|" + entry + "|" + number + "|";
  let folders = await list(channel.id);
  const resolution = resolutions(channel, folders, tag)?.preferred;
  if (resolution) folders = await list(resolution.id);
  const stream = resolution?.id.split("|")[3] ?? "main";
  const days = folders.flatMap(folder => {
    if (!folder.folder || !folder.id.startsWith(matches("DAY") + stream + "|")) return [];
    const date = folder.id.split("|").slice(4);
    if (date.length !== 3) return [];
    const time = fileTime(date.map(d => d.padStart(2, "0")).join("") + "000000");
    return Number.isFinite(time) ? [{ folder, time }] : [];
  }).sort((a,b) => b.time - a.time);
  // A new day can appear before its first clip finishes.
  for (const { folder } of days.slice(0, 2)) {
    const files = await list(folder.id);
    let latest: Recording | undefined;
    let last = -Infinity;
    for (const file of files) {
      if (!file.video || !file.id.startsWith(matches("FILE") + stream + "|")) continue;
      const parts = file.id.split("|");
      if (parts.length !== 7) continue;
      const start = fileTime(parts[5]!);
      if (start > last && start < fileTime(parts[6]!)) {
        latest = file;
        last = start;
      }
    }
    if (latest) return latest;
  }
}

// Only follow folders in the selected integration. Never use a global
// "recent" result, the name of a camera or a thumbnail as a recording.
export async function latestRecording(h: HomeAssistant, c: NormalizedConfig, signal?: AbortSignal) {
  const source = archiveSource(h, c);
  if (!source) return;
  const { history, historyId, archive } = source;
  const list: Browse = async id => {
    if (signal?.aborted) throw new Error("Cancelled");
    return browse(h, id);
  };
  const roots = await list(history);
  if (archive.platform === "frigate") {
    const folders = frigateFolders(h, historyId, roots);
    if (!folders.scoped) return;
    const clips = folders.items.find(f => f.id.includes("/event-search/clips/"));
    if (!clips) return;
    const attrs = h.states[historyId]!.attributes;
    const prefix = history + "/" + attrs.client_id + "/event/clips/" + attrs.camera_name + "/";
    const events = (await list(clips.id)).filter(i => i.video && !i.ongoing && i.id.startsWith(prefix));
    const time = (item: Recording) => item.started ?? (Number(item.id.slice(prefix.length).split("-")[0]) || 0);
    return events.sort((a,b) => time(b) - time(a))[0];
  }
  const channel = cameraFolder(h, c, roots);
  if (!channel) return;
  if (archive.platform === "reolink") {
    return reolinkLatest(list, channel, h.entities?.[historyId]?.translation_key);
  }
  const groups = await list(channel.id);
  const group = ["all", "motion"].map(type => groups.find(i => i.folder && i.id === channel.id + ":" + type)).find(Boolean);
  if (!group) return;
  const periods = await list(group.id);
  const recent = [30, 7, 1].map(n => periods.find(i => i.folder && i.id === group.id + ":recent:" + n)).find(Boolean);
  if (!recent) return;
  // Protect's relative periods are newest first, unlike its calendar folders.
  const prefix = channel.id.split(":browse:")[0] + ":event:";
  return (await list(recent.id)).find(i => i.video && i.id.startsWith(prefix));
}

// Share only metadata between visible views on the same connection. Never
// pre-open an NVR player or cache a signed playback URL.
type Lookup = { until: number; result: Promise<Recording | undefined> };
const pending = new WeakMap<object, Map<string, Lookup>>();
const refresh = 60_000;
function lookup(h: HomeAssistant, c: NormalizedConfig, key: string) {
  const scope = h.connection ?? h.entities ?? h;
  const entries = pending.get(scope) ?? new Map<string, Lookup>();
  pending.set(scope, entries);
  const now = Date.now();
  const cached = entries.get(key);
  if (cached && cached.until > now) return cached;
  for (const [k, item] of entries) if (item.until <= now) entries.delete(k);
  const controller = new AbortController();
  const result = Promise.race([
    latestRecording(h, c, controller.signal),
    new Promise<undefined>(done => {
      const timer = window.setTimeout(() => { controller.abort(); done(undefined); }, 15_000);
      controller.signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
    }),
  ]).catch(() => undefined).finally(() => controller.abort());
  const entry = { until: now + refresh, result };
  entries.set(key, entry);
  return entry;
}

export class LatestClip {
  item?: Recording;
  private key?: string;
  private scope?: object;
  private timer?: number;
  private token = 0;
  constructor(private host: ReactiveControllerHost, private refreshView: () => void) {
    host.addController(this);
  }
  hostConnected() {
    document.addEventListener("visibilitychange", this.refreshView);
  }
  hostDisconnected() {
    document.removeEventListener("visibilitychange", this.refreshView);
    this.clear();
  }
  private clear() {
    this.token++;
    window.clearTimeout(this.timer);
    this.key = this.item = this.scope = undefined;
  }
  watch(h?: HomeAssistant, c?: NormalizedConfig) {
    const source = h && c && !document.hidden && h.connection?.connected !== false && archiveSource(h, c);
    if (!source || !h || !c) {
      if (this.scope) {
        this.clear();
        this.host.requestUpdate();
      }
      return;
    }
    const attrs = h.states[source.historyId]!.attributes;
    const key = JSON.stringify([source.history, source.historyId, attrs.client_id, attrs.camera_name,
      h.entities?.[source.historyId]?.device_id, source.archive.related, source.archive.oneLens, h.entities?.[source.historyId]?.translation_key]);
    const scope = h.connection ?? h.entities ?? h;
    if (key === this.key && this.scope === scope) return;
    window.clearTimeout(this.timer);
    if (this.item && (this.key || this.scope !== scope)) {
      this.item = undefined;
      this.host.requestUpdate();
    }
    this.key = key;
    this.scope = scope;
    const token = ++this.token;
    const entry = lookup(h, c, key);
    void entry.result.then((clip: Recording | undefined) => {
      if (token !== this.token) return;
      if (this.item?.id !== clip?.id) {
        this.item = clip;
        this.host.requestUpdate();
      }
      this.timer = window.setTimeout(() => {
        this.key = undefined;
        this.refreshView();
      }, Math.max(100, entry.until - Date.now()));
    });
  }
}
