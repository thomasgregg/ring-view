import { viewerInputsChanged } from "../../src/utilities/viewer-inputs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { capabilities, dashboardConfig, nativeTalk, profile, TalkProbe } from "../../src/utilities/camera-capabilities";
import { resolveCard } from "../../src/utilities/camera-resolver";
import { asRecording, browse, mediaUrl, objectImages, pastFrame, protectRing, resolve } from "../../src/media/history";
import { RecordingHistory } from "../../src/recording-history";
import type { HomeAssistant } from "../../src/types";

const id = "camera.front";
const media = "media-source://";
function setup(platform = "reolink") {
  const ws = vi.fn().mockResolvedValue({});
  const h: HomeAssistant = { states: {}, entities: {}, hassUrl: (p = "") => "https://ha.test" + p, callWS: ws };
  function add(key: string, tag: string, features = 0, device = "front") {
    h.entities![key] = { entity_id: key, platform, device_id: device, translation_key: tag };
    h.states[key] = { entity_id: key, state: "idle", attributes: { supported_features: features } };
    h.entities = { ...h.entities };
    return h.states[key]!;
  }
  add(id, "main", 2);
  return { h, add, ws };
}

describe("device-specific camera sources", () => {
  it("uses a single Reolink channel and respects disabled roles", () => {
    const { h, add } = setup();
    add("camera.clear", "snapshots_main");
    add("camera.fluent", "sub", 2);
    add("binary_sensor.ring", "visitor");
    add("binary_sensor.other", "visitor", 0, "back");
    const c = resolveCard({ entity: id, dashboard_stream: "fluent" }, h);
    expect(c).toMatchObject({ live_entity: id, snapshot_entity: "camera.clear", doorbell_entity: "binary_sensor.ring" });
    expect(dashboardConfig(h, c).live_entity).toBe("camera.fluent");
    expect(dashboardConfig(h, { ...c, two_way_audio: true }).live_entity).toBe(id);
    expect(dashboardConfig(h, { ...c, door_entity: "lock.front" }).live_entity).toBe(id);
    h.states["camera.fluent"]!.state = "unavailable";
    expect(dashboardConfig(h, c)).toBe(c);
    const off = resolveCard({ entity: id, snapshot_entity: false, doorbell_entity: false, history_source: false }, h);
    expect(capabilities(h, off)).toMatchObject({ snapshot: "no", doorbell: "no", history: undefined });
  });

  it("avoids guessing a duplicate stream or visitor sensor", () => {
    const { h, add } = setup();
    add("camera.secondary", "main", 2);
    add("camera.front_snapshot", "snapshots_main");
    add("binary_sensor.bell", "visitor");
    expect(profile(h, id)).toMatchObject({ snapshot: undefined, doorbell: undefined, fluent: undefined });
    h.entities!["camera.secondary"]!.disabled_by = "user";
    add("binary_sensor.second", "visitor");
    expect(profile(h, id)).toMatchObject({ snapshot: "camera.front_snapshot", doorbell: undefined });
    h.devices = { front: { disabled_by: "user" } };
    expect(profile(h, id).related).toEqual([]);
  });

  it("only links Protect rings when there is a matching camera on the console", () => {
    const { h, add } = setup("unifiprotect");
    const ring = add("event.front", "doorbell");
    ring.state = "2026-12-17T17:00:00Z";
    ring.attributes = { device_class: "doorbell", event_type: "ring", event_types: ["ring"], event_id: "abc" };
    add("camera.back", "high", 2, "back");
    const c = resolveCard({ entity: id, dashboard_stream: "camera.back" }, h);
    expect(c.doorbell_entity).toBe("event.front");
    expect(dashboardConfig(h, c)).toBe(c);
    const folder = { id: media + "unifiprotect/nvr:browse:front", title: "Gate", camera: id };
    expect(protectRing(h, c, [folder], "Ring")?.id).toBe(media + "unifiprotect/nvr:event:abc");
    expect(protectRing(h, c, [{ ...folder, camera: "camera.back" }], "Ring")).toBeUndefined();
    expect(protectRing(h, c, [folder, folder], "Ring")).toBeUndefined();
    ring.attributes.event_id = "../bad";
    expect(protectRing(h, c, [folder], "Ring")).toBeUndefined();
  });

  it("keeps latest Frigate object images separate from live snapshots", () => {
    const { h, add } = setup("frigate");
    for (const [label, day] of [["person", 13], ["car", 17], ["dog", 18]] as const) {
      const o = add("image." + label, label);
      o.attributes.entity_picture = "/api/image_proxy/" + o.entity_id + "?token=demo";
      o.state = label === "dog" ? "unavailable" : "2026-12-" + day + "T18:00:00Z";
    }
    const c = resolveCard({ entity: id, preview_source: "event" }, h);
    expect(capabilities(h, c).image).toBe("image.car");
    expect(objectImages(h, c).map(o => o.id)).toEqual(["image.car", "image.person"]);
    const after = { ...h, states: { ...h.states, "image.car": { ...h.states["image.car"]!, state: "2026-12-17T19:15:00Z" } } };
    expect(viewerInputsChanged(h, after, c)).toBe(true);
    expect(viewerInputsChanged(h, after, { ...c, event_image_entity: false })).toBe(false);
    expect(c.snapshot_entity).toBeFalsy();
    expect(objectImages(h, { ...c, event_image_entity: false })).toEqual([]);
    add("camera.duplicate", "other", 2);
    expect(objectImages(h, c)).toEqual([]);
    expect(objectImages(h, { ...c, event_image_entity: "image.person" })).toHaveLength(1);
  });

  it("negotiates Talk via HA metadata without opening a stream and ignores stale answers", async () => {
    const { h, ws, add } = setup();
    add("camera.second", "sub", 2);
    const probe = new TalkProbe();
    const host = { requestUpdate: vi.fn() };
    const c = resolveCard({ entity: id }, h);
    let resolveFirst!: (val: object) => void;
    ws.mockReturnValueOnce(new Promise(r => { resolveFirst = r; }))
      .mockResolvedValueOnce({ two_way_audio: true, frontend_stream_types: ["hls"] });
    expect(probe.read(h, c, host)).toBeUndefined();
    const first = nativeTalk(h, id);
    const other = { ...c, live_entity: "camera.second" };
    probe.read(h, other, host);
    expect(await nativeTalk(h, other.live_entity)).toBe(false);
    resolveFirst({ two_way_audio: true, frontend_stream_types: ["web_rtc"] });
    expect(await first).toBe(true);
    expect(probe.read(h, other, host)).toBe(false);
    expect(ws).toHaveBeenCalledTimes(2);
    expect(host.requestUpdate).toHaveBeenCalledTimes(1);
  });
});

describe("Home Assistant recording history", () => {
  afterEach(() => document.body.replaceChildren());
  it("allows explicit HA folders on other cameras and rejects external URLs", () => {
    const { h } = setup("generic");
    expect(capabilities(h, resolveCard({ entity: id }, h)).history).toBeUndefined();
    const folder = media + "media_source/local/Door";
    expect(capabilities(h, resolveCard({ entity: id, history_source: folder }, h)).history).toBe(folder);
    expect(() => resolveCard({ entity: id, history_source: "https://example.test" }, h)).toThrow();
    for (const url of ["https://other.test/x", "//other.test/x", "data:image/jpeg,abc", "https://user@ha.test/x"]) {
      expect(mediaUrl(h, url)).toBeUndefined();
    }
  });

  it("limits browsing to the current source, folders and playable video or images", async () => {
    const { h, ws } = setup();
    const item = { media_content_id: media + "reolink/CAM|a|1", title: "Front", can_expand: true,
      thumbnail: "/api/camera_proxy/camera.front?authSig=demo" };
    expect(asRecording(h, item, "frigate")).toEqual([]);
    ws.mockResolvedValue({ children: [item, { ...item, can_expand: false, can_play: true, media_class: "music" }] });
    expect(await browse(h, media + "reolink")).toEqual([expect.objectContaining({ camera: id, folder: true })]);
  });

  it.each([["video/mp4", "video"], ["application/x-mpegURL", "hls"], ["image/jpeg", "image"]])(
    "resolves signed %s on demand", async (mime_type, kind) => {
      const { h, ws } = setup();
      ws.mockResolvedValue({ url: "/api/media/item?authSig=demo", mime_type });
      expect(await resolve(h, { id: "test", title: "test" })).toEqual({ url: "https://ha.test/api/media/item?authSig=demo", kind });
    });

  it("bounds a Reolink past snapshot to the channel and duration, including midnight", () => {
    const { h } = setup();
    const file = { id: media + "reolink/FILE|a|1|main|x|20261217235959|20261218000003", title: "Clip" };
    const channel = { id: media + "reolink/CAM|a|1", title: "Front", camera: id };
    expect(pastFrame(h, file, [channel], 2.8)).toEqual({ camera: id, timestamp: "2026-12-18T00:00:01" });
    for (const pos of [-1, NaN, 4, Infinity]) expect(pastFrame(h, file, [channel], pos)).toBeUndefined();
    expect(pastFrame(h, file, [{ ...channel, id: channel.id + "0" }], 1)).toBeUndefined();
    expect(pastFrame(h, { ...file, id: file.id.replace("1217", "0231") }, [channel], 1)).toBeUndefined();
  });

  it("retries denied folders and ignores expired clip requests after Back", async () => {
    const { h, ws } = setup();
    let finish!: (data: object) => void;
    ws.mockRejectedValueOnce(new Error("denied")).mockResolvedValueOnce({ children: [
      { title: "Clip", media_content_id: media + "reolink/clip", can_play: true, media_class: "video" },
    ] }).mockReturnValueOnce(new Promise(r => { finish = r; }));
    const history = new RecordingHistory();
    history.hass = h;
    history.config = resolveCard({ entity: id }, h);
    history.exit = vi.fn();
    document.body.append(history);
    const get = (s: string) => history.shadowRoot?.querySelector<HTMLElement>(s);
    await vi.waitFor(() => expect(get("[role=alert]")).toBeTruthy());
    get("ha-button")!.click();
    await vi.waitFor(() => expect(get(".item")).toBeTruthy());
    get(".item")!.click();
    history.back();
    finish({ url: "/late.mp4", mime_type: "video/mp4" });
    await history.updateComplete;
    expect(get("video")).toBeNull();
    expect(get(".item")).toBeTruthy();
    history.back();
    expect(history.exit).toHaveBeenCalledTimes(1);
  });
});
