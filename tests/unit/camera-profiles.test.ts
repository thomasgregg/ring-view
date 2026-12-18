import { archiveSource, latestRecording, LatestClip, retryRecording, resolutions } from "../../src/media/latest-recording";
import { viewerInputsChanged } from "../../src/utilities/viewer-inputs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { capabilities, dashboardConfig, nativeTalk, profile, TalkProbe } from "../../src/utilities/camera-capabilities";
import { resolveCard } from "../../src/utilities/camera-resolver";
import { asRecording, browse, cameraFolder, frigateFolders, mediaUrl, objectImages, pastFrame, protectRing, resolve } from "../../src/media/history";
import { historyRows } from "../../src/media/history-rows";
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
    expect(dashboardConfig(h, c)).toMatchObject({ live_entity: "camera.back", history_camera: id, snapshot_entity: id });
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
  it("pairs a Reolink live camera with Frigate history and preserves overrides", () => {
    const { h, add } = setup();
    add("camera.objects", "camera", 0, "objects");
    h.entities!["camera.objects"]!.platform = "frigate";
    const person = add("image.person", "person", 0, "objects");
    person.state = "2026-12-17T17:00:00Z";
    person.attributes.entity_picture = "/api/image_proxy/image.person";
    h.entities!["image.person"]!.platform = "frigate";
    const c = resolveCard({ entity: id, history_camera: "camera.objects" }, h);
    expect(c.live_entity).toBe(id);
    expect(capabilities(h, c)).toMatchObject({ platform: "reolink", history: media + "frigate" });
    expect(objectImages(h, c).map(i => i.id)).toEqual(["image.person"]);
    expect(capabilities(h, { ...c, history_source: false }).history).toBeUndefined();
    expect(capabilities(h, { ...c, history_source: media + "media_source/local" }).history).toBe(media + "media_source/local");
    expect(() => resolveCard({ entity: id, history_camera: "lock.front" }, h)).toThrow();
  });

  it("scopes Frigate folders by recorder and actual camera key, without exposing host names", () => {
    const { h } = setup("frigate");
    const camera = h.states[id]!;
    camera.attributes.client_id = "right";
    camera.attributes.camera_name = "gate_2";
    const folders = ["wrong", "right"].flatMap(server =>
      ["event-search/clips//////", "recordings///", "event-search/snapshots//////"].map(path => ({
        title: "Clips [private:5000]", id: media + "frigate/" + server + "/" + path, folder: true,
      })));
    const scoped = frigateFolders(h, id, folders);
    expect(scoped.scoped).toBe(true);
    expect(scoped.items.map(i => i.title)).toEqual(["Clips", "Recordings", "Snapshots"]);
    expect(scoped.items.map(i => i.id)).toEqual([
      media + "frigate/right/event-search/clips/.gate_2///gate_2//",
      media + "frigate/right/recordings/gate_2//",
      media + "frigate/right/event-search/snapshots/.gate_2///gate_2//",
    ]);
    camera.attributes.camera_name = "../bad";
    const manual = frigateFolders(h, id, folders);
    expect(manual.scoped).toBe(false);
    expect(manual.items).toHaveLength(6);
    expect(manual.items.map(i => i.id)).toEqual(folders.map(i => i.id));
    expect(manual.items.map(i => i.title).join(" ")).not.toContain("private");
  });

  it("only enters a unique matching HA camera folder", () => {
    const { h, add } = setup();
    add("camera.back", "main", 2, "back");
    add("camera.sub", "sub", 2);
    const c = resolveCard({ entity: id }, h);
    const first = { id: media + "reolink/CAM|a|1", camera: "camera.sub", title: "A", folder: true };
    const other = { ...first, id: media + "reolink/CAM|a|2", camera: "camera.back" };
    expect(cameraFolder(h, c, [other, first])).toBe(first);
    expect(cameraFolder(h, c, [other])).toBeUndefined();
    expect(cameraFolder(h, c, [first, { ...other, camera: id }])).toBeUndefined();
    add("camera.lens", "main", 2);
    expect(cameraFolder(h, c, [first])).toBeUndefined();
  });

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

  it("retries denied folders and ignores expired image requests after Back", async () => {
    const { h, ws } = setup();
    let finish!: (data: object) => void;
    ws.mockRejectedValueOnce(new Error("denied")).mockResolvedValueOnce({ children: [
      { title: "Clip", media_content_id: media + "reolink/clip", can_play: true, media_class: "image" },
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
    finish({ url: "/late.jpg", mime_type: "image/jpeg" });
    await history.updateComplete;
    expect(get(".playback img")).toBeNull();
    expect(get(".item")).toBeTruthy();
    history.back();
    expect(history.exit).toHaveBeenCalledTimes(1);
  });
});

describe("Recordings browser", () => {
  const day = (date: string) => ({ folder: true, id: media + "reolink/DAY|nvr|1|sub|" + date, title: date });
  it("uses the HA calendar around midnight and preserves original identifiers", () => {
    const { h } = setup();
    h.config = { time_zone: "Europe/Berlin" };
    const now = Date.parse("2026-12-17T23:15:00Z");
    const dates = [day("2026|12|17"), day("2026|12|18"), day("2026|12|9")];
    const rows = historyRows(h, dates, now);
    expect(rows.map(r => r.label)).toEqual(["Today", "Yesterday", expect.stringContaining("December")]);
    expect(rows[0]!.item).toBe(dates[1]);
    expect(historyRows({ ...h, language: "de" }, dates, now)[1]?.label).toBe("Gestern");
    expect(historyRows({ ...h, language: "fr" }, dates, now)[0]?.label).toBe("Aujourd’hui");
  });

  it("preserves mixed lists and invalid dates, and orders timed clips newest first", () => {
    const { h } = setup();
    const bad = day("2026|02|30");
    const items = [bad, day("2026|12|1"), day("2026|12|8")];
    expect(historyRows(h, items).map(r => r.item)).toEqual(items);
    expect(historyRows(h, items)[0]?.label).toBe(bad.title);
    const clip = (start: string) => ({ video: true, title: "Video",
      id: media + "reolink/FILE|nvr|1|sub|file|20261210" + start + "|20261210130509" });
    expect(historyRows(h, [clip("120500"), clip("130500")]).map(r => [r.label, r.detail]))
      .toEqual([["13:05:00", "00:09"], ["12:05:00", "1:00:09"]]);
  });

  it("centers the native spinner without extra text and hands videos off without resolving them twice", async () => {
    if (!customElements.get("ha-spinner")) customElements.define("ha-spinner", class extends HTMLElement {});
    const { h, ws } = setup();
    let finish!: (data: object) => void;
    ws.mockReturnValueOnce(new Promise(r => { finish = r; }));
    const view = new RecordingHistory();
    view.nativeDialog = true;
    view.hass = h;
    view.config = resolveCard({ entity: id }, h);
    const play = vi.fn();
    view.addEventListener("history-play", play);
    document.body.append(view);
    try {
      await view.updateComplete;
      const root = view.shadowRoot!;
      expect(root.querySelector("[role=status] ha-spinner")).toBeTruthy();
      expect(root.querySelector("[role=status]")?.textContent?.trim()).toBe("");
      finish({ children: [{ title: "Video", media_content_id: media + "reolink/movie", can_play: true, media_class: "movie" }] });
      await vi.waitFor(() => expect(root.querySelector(".item")).toBeTruthy());
      root.querySelector<HTMLElement>(".item")!.click();
      expect(play.mock.calls[0]![0].detail.item.id).toBe(media + "reolink/movie");
      const dialog = root.querySelector("ha-dialog");
      await view.updateComplete;
      expect(root.querySelector("ha-dialog")).toBe(dialog);
      expect(root.querySelector("ha-dialog slot")).toBeTruthy();
      expect(root.querySelector(".options, .item")).toBeNull();
      view.back();
      await view.updateComplete;
      expect(root.querySelector(".item")?.textContent).toContain("Video");
      expect(ws).toHaveBeenCalledTimes(1);
    } finally { view.remove(); }
  });

  it("hides search on time-only lists and authenticates thumbnail requests without starting playback", async () => {
    const { h, ws } = setup();
    const path = "/api/reolink/thumbnail/recorder/0/sub/20261213000005";
    const fetch = vi.fn(async () => new Response(null, { status: 404 }));
    h.fetchWithAuth = fetch;
    ws.mockResolvedValue({ children: Array.from({ length: 14 }, (_, i) => ({
      title: `00:${10 + i}:00 0:05:00`, media_content_id: media + "reolink/clip" + i,
      can_play: true, media_class: "video", thumbnail: i === 0 ? path : "https://other.invalid/img",
    })) });
    const view = new RecordingHistory();
    view.hass = h;
    view.config = resolveCard({ entity: id }, h);
    document.body.append(view);
    try {
      await vi.waitFor(() => expect(view.shadowRoot?.querySelectorAll(".item")).toHaveLength(14));
      expect(view.shadowRoot!.querySelector("input, ha-input-search")).toBeNull();
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
      expect(fetch).toHaveBeenCalledWith(path, { signal: expect.anything() });
      expect(view.shadowRoot!.querySelectorAll(".graphic svg")).toHaveLength(14);
      expect(view.shadowRoot!.querySelector("img")).toBeNull();
      expect(ws).toHaveBeenCalledTimes(1);
      const play = vi.fn();
      view.addEventListener("history-play", play);
      view.shadowRoot!.querySelector<HTMLElement>(".item")!.click();
      expect(play).toHaveBeenCalledTimes(1);
    } finally { view.remove(); }
  });

  it("passes a relative authenticated path to HA Media for fixed image tiles", async () => {
    const { h, ws } = setup();
    if (!customElements.get("ha-media-browser-thumbnail")) customElements.define("ha-media-browser-thumbnail", class extends HTMLElement {});
    const path = "/api/reolink/thumbnail/recorder/0/sub/20261213000005";
    h.fetchWithAuth = vi.fn();
    ws.mockResolvedValue({ children: [{ title: "Clip", media_content_id: media + "reolink/clip",
      can_play: true, media_class: "image", thumbnail: h.hassUrl(path) }] });
    const view = new RecordingHistory();
    view.hass = h;
    view.config = resolveCard({ entity: id }, h);
    document.body.append(view);
    try {
      await vi.waitFor(() => {
        const thumb = view.shadowRoot!.querySelector("ring-view-history-thumbnail");
        expect(thumb?.shadowRoot?.querySelector<HTMLElement & { url: string }>("ha-media-browser-thumbnail")?.url).toBe(path);
      });
      expect(h.fetchWithAuth).not.toHaveBeenCalled();
    } finally { view.remove(); }
  });

  it.each([
    ["de", "Startzeit", "Dauer"], ["fr", "Heure de début", "Durée"], ["nl", "Start time", "Duration"],
  ])("labels only fully timed lists in %s, including on return from a clip", async (language, start, duration) => {
    const { h, ws } = setup();
    h.language = language;
    const clip = { can_play: true, media_class: "video", title: "Clip",
      media_content_id: media + "reolink/FILE|a|1|main|x|20261217005728|20261217010000" };
    ws.mockResolvedValueOnce({ children: [{ media_content_id: media + "reolink/day", can_expand: true }, clip] })
      .mockResolvedValueOnce({ children: [clip] });
    const view = new RecordingHistory();
    view.hass = h;
    view.config = resolveCard({ entity: id }, h);
    document.body.append(view);
    const root = view.shadowRoot!;
    try {
      await vi.waitFor(() => expect(root.querySelectorAll(".item")).toHaveLength(2));
      expect(root.querySelector(".columns")).toBeNull();
      root.querySelector<HTMLElement>(".item")!.click();
      await vi.waitFor(() => expect(root.querySelector(".columns")).toBeTruthy());
      expect(root.querySelector(".columns")?.nextElementSibling).toBe(root.querySelector(".library"));
      expect(root.querySelector(".columns [slot=headline]")?.textContent).toBe(start);
      expect(root.querySelector(".columns [slot=end]")?.textContent).toBe(duration);
      const button = root.querySelector<HTMLElement>(".item")!;
      expect(button.getAttribute("aria-label")).toBe(start + " 00:57:28, " + duration + " 02:32");
      button.click();
      await view.updateComplete;
      expect(root.querySelector(".columns")).toBeNull();
      view.back();
      await view.updateComplete;
      expect(root.querySelectorAll(".columns")).toHaveLength(1);
      expect(root.querySelector(".library .columns")).toBeNull();
      expect(ws).toHaveBeenCalledTimes(2);
    } finally { view.remove(); }
  });

  it.each(["video", "image"])("focuses the first new %s after each Show more action", async (kind) => {
    const { h, ws } = setup();
    ws.mockResolvedValue({ children: Array.from({ length: 49 }, (_, i) => ({
      title: "Clip " + i, media_content_id: media + "reolink/clip" + i,
      can_play: true, media_class: kind, thumbnail: kind === "image" ? "/api/reolink/thumbnail/" + i : undefined,
    })) });
    const view = new RecordingHistory();
    view.hass = h;
    view.config = resolveCard({ entity: id }, h);
    document.body.append(view);
    const root = view.shadowRoot!;
    const items = () => root.querySelectorAll(kind === "image" ? ".grid .item" : ".library .item");
    try {
      await vi.waitFor(() => expect(items()).toHaveLength(24));
      for (const index of [24, 48]) {
        const more = root.querySelector<HTMLElement>(".show-more > *")!;
        expect(more.textContent?.trim()).toBe("Show more");
        more.focus();
        more.click();
        await view.updateComplete;
        expect(items()).toHaveLength(index === 24 ? 48 : 49);
        expect(root.activeElement).toBe(items()[index]);
      }
      expect(root.querySelector(".show-more")).toBeNull();
      expect(ws).toHaveBeenCalledTimes(1);
    } finally { view.remove(); }
  });

  it("uses native HA slots and keeps the dialog mounted during navigation", async () => {
    const { h, ws } = setup();
    ws.mockResolvedValue({ children: [{ title: "Camera", media_content_id: media + "reolink/folder", can_expand: true }] });
    const view = new RecordingHistory();
    view.nativeDialog = true;
    view.hass = h;
    view.config = resolveCard({ entity: id }, h);
    document.body.append(view);
    try {
      await vi.waitFor(() => expect(view.shadowRoot?.querySelector(".item")).toBeTruthy());
      const dialog = view.shadowRoot!.querySelector<HTMLElement & { headerTitle?: string }>("ha-dialog")!;
      expect(dialog.headerTitle).toBe("Recordings");
      expect(dialog.getAttribute("width")).toBe("medium");
      expect(dialog.querySelector("[slot=headerNavigationIcon]")).toBeTruthy();
      dialog.querySelector<HTMLElement>(".item")!.click();
      await view.updateComplete;
      expect(dialog.headerTitle).toBe("Camera");
      view.back();
      await view.updateComplete;
      expect(view.shadowRoot!.querySelector("ha-dialog")).toBe(dialog);
      expect(dialog.headerTitle).toBe("Recordings");
      expect(ws).toHaveBeenCalledTimes(2);
    } finally { view.remove(); }
  });
});

describe("latest archive video", () => {
  const folder = (media_content_id: string, key = "") => ({ media_content_id, can_expand: true,
    thumbnail: key ? "/api/camera_proxy/" + key : null });
  const video = (media_content_id: string) => ({ media_content_id, media_class: "video", can_play: true });
  const root = media + "reolink/";
  const channel = folder(root + "CAM|hub|1", id);

  it("only retries an exact recording on the same channel and lens", async () => {
    const { h, ws } = setup();
    const original = { id: root + "FILE|hub|1|sub|x|20261216230000|20261216230100", title: "Clip" };
    const alt = original.id.replace("|sub|", "|main|");
    const options = [folder(root + "RES|hub|1|main"), folder(root + "RES|hub|1|sub")];
    const items = options.map(f => ({ id: f.media_content_id, folder: true, title: "Quality" }));
    expect(resolutions({ id: channel.media_content_id, title: "Camera" }, items, "sub")?.preferred).toBe(items[1]);
    expect(resolutions({ id: channel.media_content_id, title: "Camera" }, items, "main")?.preferred).toBe(items[0]);
    for (const [ids, expected] of [
      [[alt], alt], [[alt, alt], original.id], [[alt.replace("|1|", "|2|")], original.id],
      [[alt.replace("230100", "230200")], original.id], [[alt.replace("|main|", "|autotrack_main|")], original.id],
    ] as const) {
      ws.mockResolvedValueOnce({ children: options })
        .mockResolvedValueOnce({ children: [folder(root + "DAY|hub|1|main|2026|12|16")] })
        .mockResolvedValueOnce({ children: ids.map(video) });
      expect((await retryRecording(h, original, () => true)).id).toBe(expected);
    }
    ws.mockResolvedValueOnce({ children: options });
    expect(await retryRecording(h, original, () => false)).toBe(original);
    expect(ws).toHaveBeenCalledTimes(16);
  });

  it("uses the chosen Fluent channel and the newest valid clip across midnight", async () => {
    const { h, ws, add } = setup();
    add("camera.low", "sub", 2);
    const file = root + "FILE|hub|1|sub|file|20261216230000|20261216230100";
    ws.mockResolvedValueOnce({ children: [channel] })
      .mockResolvedValueOnce({ children: [folder(root + "RES|hub|1|main"), folder(root + "RES|hub|1|sub")] })
      .mockResolvedValueOnce({ children: [16, 17, 9].map(n => folder(root + "DAY|hub|1|sub|2026|12|" + n)) })
      .mockResolvedValueOnce({ children: [] })
      .mockResolvedValueOnce({ children: [video(file.replace("230000", "220000")), video(file),
        video(file.replace("230000", "231000")), video(file.replace("|1|", "|2|").replace("230000", "230030"))] });
    expect((await latestRecording(h, resolveCard({ entity: "camera.low" }, h)))?.id).toBe(file);
    expect(ws.mock.calls.map(([m]) => m.media_content_id)).toEqual([media + "reolink", channel.media_content_id,
      root + "RES|hub|1|sub", root + "DAY|hub|1|sub|2026|12|17", root + "DAY|hub|1|sub|2026|12|16"]);
    expect(ws.mock.calls.every(([m]) => m.type === "media_source/browse_media")).toBe(true);
  });

  it("never guesses an ambiguous NVR channel, overrides direct playback or scans arbitrary folders", async () => {
    const { h, ws } = setup();
    const c = resolveCard({ entity: id }, h);
    for (const settings of [{ recording_entity: "camera.clip" }, { recording_entity: false as const },
      { history_source: false as const, recording_entity: false as const }, { history_source: media + "reolink/custom" }]) {
      expect(archiveSource(h, resolveCard({ entity: id, ...settings }, h))).toBeUndefined();
    }
    expect(ws).not.toHaveBeenCalled();
    ws.mockResolvedValueOnce({ children: [channel, folder(root + "CAM|hub|2", id)] });
    expect(await latestRecording(h, c)).toBeUndefined();
    expect(ws).toHaveBeenCalledTimes(1);
  });

  it.each(["reolink", "unifiprotect", "frigate"])("hides %s history independently of the latest clip", platform => {
    const { h } = setup(platform);
    const config = resolveCard({ entity: id, history_source: false }, h);
    expect(capabilities(h, config).history).toBeUndefined();
    expect(archiveSource(h, config)).toMatchObject({ history: media + platform, historyId: id });
    expect(archiveSource(h, { ...config, recording_entity: "camera.direct" })).toBeUndefined();
    h.config = { components: [] };
    expect(archiveSource(h, config)).toBeUndefined();
  });

  it("restricts Protect to the scoped recent event directory and excludes thumbnails", async () => {
    const { h, ws } = setup("unifiprotect");
    const server = media + "unifiprotect/nvr";
    const camera = server + ":browse:front";
    ws.mockResolvedValueOnce({ children: [folder(server + ":browse:all", id), folder(camera, id)] })
      .mockResolvedValueOnce({ children: [folder(camera + ":all")] })
      .mockResolvedValueOnce({ children: [folder(camera + ":all:recent:30")] })
      .mockResolvedValueOnce({ children: [video(server + ":eventthumb:preview"), video(server + ":event:latest")] });
    expect((await latestRecording(h, resolveCard({ entity: id }, h)))?.id).toBe(server + ":event:latest");
  });

  it("uses only completed Frigate event clips on the explicitly chosen camera", async () => {
    const { h, ws, add } = setup();
    const camera = add("camera.archive", "events", 2, "server");
    h.entities![camera.entity_id]!.platform = "frigate";
    camera.attributes = { client_id: "nvr", camera_name: "gate" };
    const server = media + "frigate/nvr/";
    const event = server + "event/clips/gate/";
    ws.mockResolvedValueOnce({ children: [folder(server + "event-search/clips/")] })
      .mockResolvedValueOnce({ children: [video(event + "1-a"), video(event + "2-b"),
        video(server + "event/clips/rear/8-b"),
        { ...video(event + "3-c"), frigate: { event: { start_time: 3, end_time: null } } }] });
    const c = resolveCard({ entity: id, history_camera: camera.entity_id, history_source: false }, h);
    expect((await latestRecording(h, c))?.id).toBe(event + "2-b");
    expect(ws.mock.calls[1]![0].media_content_id).toBe(server + "event-search/clips/.gate///gate//");
  });

  it("shares discovery and ignores stale results after switching sources", async () => {
    const { h, ws } = setup();
    const c = resolveCard({ entity: id }, h);
    const host = { addController: vi.fn(), requestUpdate: vi.fn() } as never;
    const a = new LatestClip(host, vi.fn()), b = new LatestClip(host, vi.fn());
    ws.mockResolvedValueOnce({ children: [channel] })
      .mockResolvedValueOnce({ children: [folder(root + "DAY|hub|1|main|2026|12|17")] })
      .mockResolvedValueOnce({ children: [video(root + "FILE|hub|1|main|file|20261217010000|20261217010100")] });
    a.watch(h,c);
    b.watch(h, { ...c, history_source: false });
    a.watch(h, { ...c, recordingDisabled: true });
    await vi.waitFor(() => expect(b.item?.video).toBe(true));
    expect(a.item).toBeUndefined();
    expect(ws).toHaveBeenCalledTimes(3);
    b.hostDisconnected();
  });
});
