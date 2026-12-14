import { afterEach, describe, expect, it } from "vitest";
import "../../src/index";
import type { HomeAssistant } from "../../src/types";
import { recordingMediaMarker } from "../../src/utilities/preview-selection";
import { recordingSourceMarker } from "../../src/utilities/recording-source";

const rec = "camera.entry";
const snap = "camera.snapshot";
const sensor = "sensor.renamed";
const older = "2026-09-06T12:00:00Z";
const newer = "2026-09-06T12:02:00Z";
const middle = Date.parse("2026-09-06T12:01:00Z") / 1000;

function fixture(time?: string, version = "2026.12.3"): HomeAssistant {
  return {
    config: { version },
    entities: {
      [rec]: { entity_id: rec, platform: "ring", device_id: "entry" },
      [sensor]: {
        entity_id: sensor, device_id: "entry", platform: "ring", translation_key: "last_recording",
      },
    },
    states: {
      [rec]: { entity_id: rec, state: "idle", attributes: {
        last_video_id: 70, video_url: "/video?signature=1",
      } },
      [snap]: { entity_id: snap, state: "idle", attributes: { timestamp: middle } },
      "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
      "event.motion": { entity_id: "event.motion", state: newer, attributes: {} },
      ...(time ? { [sensor]: { entity_id: sensor, state: time, attributes: {} } } : {}),
    },
    hassUrl: (path = "") => path,
    callWS: async () => ({}) as never,
  };
}

async function mount(hass: HomeAssistant) {
  const card = document.createElement("ring-view");
  card.setConfig({
    recording_entity: rec, snapshot_entity: snap, live_entity: "camera.live",
    preview_source: "newest", last_activity_entity: "event.motion",
  });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  return {
    selected: () => card.shadowRoot?.querySelector("img")?.dataset.entityId,
    async update(id: string, attributes: Record<string, unknown>, state?: string) {
      const current = card.hass!.states[id]!;
      card.hass = { ...card.hass!, states: { ...card.hass!.states,
        [id]: { ...current, state: state ?? current.state, attributes: { ...current.attributes, ...attributes } },
      } };
      await card.updateComplete;
    },
  };
}

describe("newest dashboard preview", () => {
  afterEach(() => document.body.replaceChildren());

  it("keeps a newer snapshot through signed URL rotation and switches for a new ID", async () => {
    const card = await mount(fixture());
    await card.update(snap, { timestamp: middle + 10 });
    expect(card.selected()).toBe(snap);
    await card.update(rec, { video_url: "/video?signature=2" });
    expect(card.selected()).toBe(snap);
    await card.update(rec, { last_video_id: undefined, video_url: undefined }, "unavailable");
    await card.update(rec, { last_video_id: "70", video_url: "/video?signature=3" }, "idle");
    expect(card.selected()).toBe(snap);
    await card.update(rec, { last_video_id: 71 });
    expect(card.selected()).toBe(rec);
  });

  it("keeps playback URL changes observable for Event Select", () => {
    const clip = (signature: number) => ({
      entity_id: "select.events", state: "Ding 1",
      attributes: { eventId: "123", recordingUrl: "/video?signature=" + signature },
    });
    expect(recordingMediaMarker(clip(1))).toEqual(recordingMediaMarker(clip(2)));
    expect(recordingSourceMarker(clip(1))).not.toEqual(recordingSourceMarker(clip(2)));
  });

  it("uses the recording sensor independently of the activity badge and waits for the camera", async () => {
    const card = await mount(fixture(older));
    expect(card.selected()).toBe(snap);
    await card.update(sensor, {}, newer);
    expect(card.selected()).toBe(snap);
    await card.update(rec, { video_url: "/video?signature=3" });
    expect(card.selected()).toBe(snap);
    await card.update(rec, { last_video_id: 71 });
    expect(card.selected()).toBe(rec);
    await card.update(snap, { timestamp: middle + 1 });
    expect(card.selected()).toBe(rec);
  });

  it("rechecks a late sensor update even when the badge shows motion", async () => {
    const card = await mount(fixture(older));
    await card.update(rec, { last_video_id: 71 });
    await card.update(sensor, {}, "2026-09-06T12:00:45Z");
    expect(card.selected()).toBe(snap);
  });

  it("falls back when the sensor disappears and compares times again on recovery", async () => {
    const card = await mount(fixture(older));
    expect(card.selected()).toBe(snap);
    await card.update(sensor, {}, "unavailable");
    expect(card.selected()).toBe(rec);
    await card.update(sensor, {}, older);
    expect(card.selected()).toBe(snap);
  });

  it("uses the sensor on newer Core versions and honors the fallback on a tie", async () => {
    const card = await mount(fixture(older, "2027.1.0"));
    expect(card.selected()).toBe(snap);
    await card.update(snap, { timestamp: Date.parse(older) / 1000 });
    expect(card.selected()).toBe(rec);
  });

  it.each(["2026.12.2", "2026.10.1", "unknown", "2026.12.3b0"])(
    "does not assume camera and sensor agreement on %s", async (version) => {
      expect((await mount(fixture(older, version))).selected()).toBe(rec);
    },
  );

  it("prefers an explicit capture time and ignores invalid or unrelated sensors", async () => {
    const direct = fixture(older);
    direct.states[rec]!.attributes.recorded_at = newer;
    const noUrl = fixture(older);
    delete noUrl.states[rec]!.attributes.video_url;
    const foreign = fixture(older);
    foreign.entities![sensor]!.device_id = "other";
    const disabled = fixture(older);
    disabled.entities![sensor]!.disabled_by = "user";
    const ambiguous = fixture(older);
    ambiguous.entities!["sensor.second"] = { ...ambiguous.entities![sensor]!, entity_id: "sensor.second" };
    ambiguous.states["sensor.second"] = { entity_id: "sensor.second", state: older, attributes: {} };
    for (const hass of [direct, noUrl, foreign, disabled, ambiguous, fixture("unavailable"), fixture("0"), fixture("2100-01-01T10:00:00Z")]) {
      expect((await mount(hass)).selected()).toBe(rec);
    }
  });
});
