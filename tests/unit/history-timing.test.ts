import { describe, expect, it, vi } from "vitest";
import { asRecording, type MediaItem } from "../../src/media/history";
import { historyRows } from "../../src/media/history-rows";
import { RecordingHistory } from "../../src/recording-history";
import { resolveCard } from "../../src/utilities/camera-resolver";
import type { HomeAssistant } from "../../src/types";

const hass: HomeAssistant = {
  states: {}, language: "en", config: { time_zone: "Europe/Berlin" },
  hassUrl: (path = "") => "https://ha.test" + path, callWS: vi.fn(),
};
const video = { title: "Gate", media_class: "video", can_play: true, media_content_id: "media-source://custom/gate" };
const protect = { ...video, media_content_id: "media-source://unifiprotect/nvr:event:abcd" };
const start = Date.parse("2026-03-29T00:59:58Z") / 1000;
const frigate = {
  ...video, title: "2026-03-29 01:59:58 [4s, Person 95%]", media_content_id: "media-source://frigate/nvr/event/clips/gate/123-a",
  frigate: { event: { start_time: start + 0.125, end_time: start + 4.875 } },
};
function row(item: MediaItem, h = hass) {
  return historyRows(h, asRecording(h, item, item.media_content_id.split("/")[2]!))[0]!;
}

describe("recording times from Home Assistant media sources", () => {
  it("uses HA local time and elapsed Frigate event seconds across a clock change", () => {
    expect(row(frigate)).toMatchObject({ label: "01:59:58", detail: "00:04", supporting: "3/29/26 · Person 95%" });
    expect(row(frigate, { ...hass, language: "de", config: { time_zone: "UTC" } }))
      .toMatchObject({ label: "00:59:58", supporting: "29.03.26 · Person 95%" });
    expect(row({ ...frigate, frigate: { event: { start_time: start, end_time: null } } }))
      .toMatchObject({ label: frigate.title, item: { ongoing: true } });
    expect(row({ ...frigate, media_class: "image" }).detail).toBeUndefined();
    expect(row({ ...frigate, can_expand: true }).detail).toBeUndefined();
    expect(row({ ...frigate, media_content_id: video.media_content_id }).detail).toBeUndefined();
    expect(row(frigate, { ...hass, config: { time_zone: "Invalid" } }).detail).toBeUndefined();
  });

  it.each([
    ["12/14/26 00:57:27 1h 2m 3s Motion Event", "1:02:03", "12/14/26 · Motion Event"],
    ["14.12.2026 00:57:27 2m Ring Event", "02:00", "14.12.2026 · Ring Event"],
    ["2026-12-14 00:57:27 5s Object Detection - Vehicle", "00:05", "2026-12-14 · Object Detection - Vehicle"],
    ["14/12/26 00:57:27 1h 3s Audio Detection - Smoke", "1:00:03", "14/12/26 · Audio Detection - Smoke"],
  ])("recognizes Protect's event format %s without guessing the date order", (title, detail, supporting) => {
    expect(row({ ...protect, title })).toMatchObject({ label: "00:57:27", detail, supporting });
    expect(row({ ...video, title }).detail).toBeUndefined();
    expect(row({ ...protect, title, media_content_id: protect.media_content_id.replace(":event:", ":eventthumb:") }).detail).toBeUndefined();
  });

  it.each(["02/30/26 12:00:00 3s Ring Event", "12/14/26 25:00:00 3s Ring Event", "12/14/26 12:00:00 66s Motion Event",
    "12/14/26 12:00:00 3s Unknown", "Ring", "12/14/26 12:00:00 0s Ring Event"])("preserves %s", title => {
    const result = row({ ...protect, title });
    expect(result.label).toBe(title);
    expect(result.detail).toBeUndefined();
  });

  it("supports Shelly storage titles only for actual Shelly videos", () => {
    const title = "2026-12-18 07:04:01 - manual - 13.5s";
    const clip = { ...video, title, media_content_id: "media-source://shelly/entry:123" };
    expect(row(clip)).toMatchObject({ label: "07:04:01", detail: "00:13", supporting: "2026-12-18 · manual" });
    expect(row({ ...clip, title: title.replace("12-18", "02-30") }).detail).toBeUndefined();
    expect(row({ ...video, title }).detail).toBeUndefined();
  });

  it("accepts absolute timestamps with offsets, Unix seconds or milliseconds, and duration in seconds", () => {
    for (const start_time of [start, start * 1000, "2026-03-29T01:59:58+01:00"]) {
      expect(row({ ...video, start_time, end_time: "2026-03-29T01:00:00Z" }))
        .toMatchObject({ label: "01:59:58", detail: "00:02", supporting: "3/29/26 · Gate" });
    }
    expect(row({ ...video, start_time: start, duration: 3600 }).detail).toBe("1:00:00");
    expect(row({ ...video, start_time: start, duration: 0.5 }).detail).toBe("<00:01");
  });

  it.each([{ start_time: start, end_time: start }, { start_time: start, end_time: start - 1 },
    { start_time: start, duration: Infinity }, { start_time: start, duration: -1 },
    { start_time: start, end_time: null, duration: 12 }, { start_time: start, end_time: "bad", duration: 12 },
    { start_time: "2026-02-30T12:00:00Z", duration: 2 }, { start_time: "2026-01-01T12:00:00", duration: 2 },
    { start_time: start }, { duration: 12 }])("leaves incomplete or invalid data alone %o", fields => {
    const result = row({ ...video, ...fields });
    expect(result.label).toBe("Gate");
    expect(result.detail).toBeUndefined();
  });

  it("sorts completed events by instant through a repeated hour without moving folders", () => {
    const videos = ["2026-10-25T02:55:00+02:00", "2026-10-25T02:05:00+01:00"].flatMap(start_time =>
      asRecording(hass, { ...video, start_time, duration: 35 }, "custom"));
    expect(historyRows(hass, videos).map(r => r.label)).toEqual(["02:05:00", "02:55:00"]);
    const mixed = [{ id: "folder", folder: true, title: "Gate" }, ...videos];
    expect(historyRows(hass, mixed).map(r => r.item)).toEqual(mixed);
  });

  it("leaves an ongoing Frigate event untimed and suppresses headings for a mixed list", async () => {
    const children = [frigate, { ...frigate, title: "Ongoing", media_content_id: frigate.media_content_id + "x",
      frigate: { event: { start_time: start + 5, end_time: null } } }];
    const view = new RecordingHistory();
    view.hass = { ...hass, callWS: vi.fn().mockResolvedValue({ children }) };
    view.config = resolveCard({ entity: "camera.gate", history_source: "media-source://frigate/nvr" }, view.hass);
    document.body.append(view);
    const root = view.shadowRoot!;
    try {
      await vi.waitFor(() => expect(root.querySelectorAll(".item")).toHaveLength(2));
      expect(root.querySelector(".columns")).toBeNull();
      expect(root.querySelectorAll(".meta")).toHaveLength(1);
      expect(root.querySelector(".meta")?.textContent).toBe("00:04");
      expect(root.textContent).toContain("Ongoing");
    } finally { view.remove(); }
  });

  it("keeps Protect events searchable, opens the original id, and restores the filtered list", async () => {
    const children = Array.from({ length: 12 }, (_, i) => ({
      ...protect, media_content_id: protect.media_content_id + i,
      title: "12/14/26 00:57:27 2m 32s " + (i ? "Motion Event" : "Ring Event"),
    }));
    const callWS = vi.fn().mockResolvedValue({ children });
    const view = new RecordingHistory();
    view.hass = { ...hass, callWS };
    view.config = resolveCard({ entity: "camera.gate", history_source: "media-source://unifiprotect" }, view.hass);
    document.body.append(view);
    const root = view.shadowRoot!;
    try {
      await vi.waitFor(() => expect(root.querySelectorAll(".item")).toHaveLength(12));
      const input = root.querySelector("input")!;
      input.value = "ring event";
      input.dispatchEvent(new Event("input"));
      await view.updateComplete;
      expect(root.querySelectorAll(".item")).toHaveLength(1);
      expect(root.querySelector(".columns")).toBeTruthy();
      const clip = root.querySelector<HTMLElement>(".item")!;
      expect(clip.getAttribute("aria-label")).toBe("Start time 00:57:27, 12/14/26 · Ring Event, Duration 02:32");
      expect(clip.querySelector("[slot=supporting-text]")?.textContent).toBe("12/14/26 · Ring Event");
      const play = vi.fn();
      view.addEventListener("history-play", play);
      clip.click();
      await view.updateComplete;
      expect(play.mock.calls[0]![0].detail.item.id).toBe(children[0]!.media_content_id);
      expect(root.querySelector("[slot=title]")?.textContent).toBe(children[0]!.title);
      view.back();
      await view.updateComplete;
      expect(root.querySelectorAll(".item")).toHaveLength(1);
      expect(root.querySelector(".columns")).toBeTruthy();
      expect(callWS).toHaveBeenCalledTimes(1);
    } finally { view.remove(); }
  });
});
