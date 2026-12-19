import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { HomeAssistant } from "../../src/types";
import { TestCameraStream } from "../setup";

const config = normalizeConfig({ live_entity: "camera.live", recording_entity: "camera.recording" });
const hass: HomeAssistant = {
  states: {
    "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
    "camera.recording": {
      entity_id: "camera.recording", state: "idle",
      attributes: { video_url: "https://example.test/recording.mp4" },
    },
  },
  hassUrl: (path = "") => path,
  callWS: async () => ({}) as never,
};
const flush = () => vi.advanceTimersByTimeAsync(0);

async function mount() {
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = hass;
  document.body.append(dialog);
  dialog.showDialog({ mode: "last_recording", config });
  await flush();
  const video = () => dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback")!;
  return { dialog, video };
}

function ringMqttHass(recordingUrl?: string): HomeAssistant {
  return {
    ...hass,
    states: {
      ...hass.states,
      "select.front_door_events": {
        entity_id: "select.front_door_events",
        state: "Ding 1",
        attributes: {
          eventId: "event-1",
          ...(recordingUrl === undefined ? {} : { recordingUrl }),
        },
      },
      "camera.snapshot": {
        entity_id: "camera.snapshot",
        state: "idle",
        attributes: { entity_picture: "/snapshot.jpg" },
      },
    },
    entities: {
      "select.front_door_events": {
        entity_id: "select.front_door_events",
        platform: "mqtt",
        device_id: "front-door",
        unique_id: "083a8804c4c5_event_select",
        original_name: "Event Select",
      },
      "camera.snapshot": {
        entity_id: "camera.snapshot",
        platform: "mqtt",
        device_id: "front-door",
      },
    },
    callService: vi.fn(async () => undefined),
  };
}

async function mountRingMqtt(recordingUrl?: string) {
  const dialog = document.createElement("ring-view-dialog");
  const mqttHass = ringMqttHass(recordingUrl);
  dialog.hass = mqttHass;
  document.body.append(dialog);
  dialog.showDialog({
    mode: "last_recording",
    config: normalizeConfig({
      recording_entity: "select.front_door_events",
      live_entity: "camera.live",
      snapshot_entity: "camera.snapshot",
    }),
  });
  await flush();
  return { dialog, hass: mqttHass };
}

describe("recording player lifecycle", () => {
  it.each(["together", "id-first", "url-first"])("pairs an event with its own URL (%s)", async order => {
    const first = "https://example.test/a.mp4", second = "https://example.test/b.mp4";
    const { dialog, hass: h } = await mountRingMqtt(first);
    const id = "select.front_door_events";
    const video = () => dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback");
    const update = async (eventId: string, recordingUrl: string) => {
      dialog.hass = { ...h, states: { ...h.states, [id]: {
        ...h.states[id]!, attributes: { eventId, recordingUrl },
      } } };
      await flush();
      video()?.dispatchEvent(new Event("canplay"));
      await flush();
    };
    video()!.dispatchEvent(new Event("canplay"));
    await flush();
    if (order === "id-first") {
      await update("event-2", first);
      expect(video()).toBeNull();
    }
    if (order === "url-first") await update("event-1", second);
    await update("event-2", second);
    await vi.advanceTimersByTimeAsync(71_000);
    expect(video()?.src).toBe(second);
    expect(h.callService).not.toHaveBeenCalled();
  });

  it("never revives the previous clip on timeout or Retry while the new URL is missing", async () => {
    const { dialog, hass: h } = await mountRingMqtt("https://example.test/old.mp4");
    const id = "select.front_door_events";
    const update = async (recordingUrl: string) => {
      dialog.hass = { ...h, states: { ...h.states, [id]: {
        ...h.states[id]!, attributes: { eventId: "event-2", recordingUrl },
      } } };
      await flush();
    };
    await update("https://example.test/old.mp4");
    await vi.advanceTimersByTimeAsync(70_001);
    const root = dialog.shadowRoot!;
    root.querySelector<HTMLButtonElement>(".error-state .primary")!.click();
    await flush();
    expect(root.querySelector(".video-fallback")).toBeNull();
    await update("https://example.test/new.mp4");
    expect(root.querySelector<HTMLVideoElement>(".video-fallback")?.src).toBe("https://example.test/new.mp4");
  });

  it("preserves paused video on signed URL rotation and remounts for a different event", async () => {
    const { dialog, hass: h } = await mountRingMqtt("https://example.test/a?first");
    const id = "select.front_door_events";
    const video = () => dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback")!;
    const original = video();
    original.dispatchEvent(new Event("canplay"));
    await flush();
    original.currentTime = 6;
    original.dispatchEvent(new Event("pause"));
    const renew = async (eventId: string) => {
      dialog.hass = { ...h, states: { ...h.states, [id]: {
        ...h.states[id]!, attributes: { eventId, recordingUrl: "https://example.test/a?second" },
      } } };
      await flush();
    };
    await renew("event-1");
    expect(video()).toBe(original);
    expect(video().currentTime).toBe(6);
    expect(video().src).toContain("?first");
    await renew("event-2");
    expect(video()).not.toBe(original);
    expect(video().src).toContain("?second");
  });

  it("keeps dashboard video controls hidden during playback", async () => {
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showInline({ mode: "last_recording", config: { ...config, dashboard_controls: false }, start: "last_recording" });
    dialog.setInlineVisible(true);
    await flush();
    const video = dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback")!;
    for (const event of ["play", "pause", "ended"]) {
      video.dispatchEvent(new Event(event));
      expect(video.controls).toBe(false);
    }
  });

  it("hides pending and failed posters and recovers when a replacement loads", async () => {
    const { dialog } = await mount();
    const poster = dialog.shadowRoot!.querySelector<HTMLImageElement>(".poster")!;
    expect(poster.style.visibility).toBe("hidden");
    poster.dispatchEvent(new Event("load"));
    await dialog.updateComplete;
    expect(poster.style.visibility).toBe("visible");
    poster.dispatchEvent(new Event("error"));
    await dialog.updateComplete;
    expect(poster.style.visibility).toBe("hidden");
    expect(dialog.shadowRoot!.querySelector(".video-fallback")).not.toBeNull();
    dialog.hass = {
      ...hass,
      states: {
        ...hass.states,
        "camera.recording": {
          ...hass.states["camera.recording"]!,
          attributes: { ...hass.states["camera.recording"]!.attributes, entity_picture: "/replacement.jpg" },
        },
      },
    };
    await dialog.updateComplete;
    expect(poster.style.visibility).toBe("hidden");
    poster.dispatchEvent(new Event("load"));
    await dialog.updateComplete;
    expect(poster.style.visibility).toBe("visible");
  });
  beforeEach(() => {
    vi.useFakeTimers();
    TestCameraStream.autoLoad = false;
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([true, false])("keeps dashboard age independent of Loading and preserves expanded playback (inline=%s)", async (inline) => {
    const dialog = document.createElement("ring-view-dialog");
    const sensor = { entity_id: "sensor.activity", state: new Date(Date.now() - 180000).toISOString(), attributes: {} };
    dialog.hass = { ...hass, states: { ...hass.states, [sensor.entity_id]: sensor } };
    document.body.append(dialog);
    const options = { mode: "last_recording" as const, config: normalizeConfig({
      live_entity: "camera.live", recording_entity: "camera.recording",
      last_activity_entity: sensor.entity_id, show_name: true, name: "Entrance",
    }) };
    if (inline) {
      dialog.showInline({ ...options, start: "last_recording" });
      dialog.setInlineVisible(true);
    } else {
      dialog.showDialog(options);
    }
    await flush();
    const root = dialog.shadowRoot!;
    const title = root.querySelector("h2");
    const video = root.querySelector("video.video-fallback")!;
    expect(root.querySelectorAll(".media-badge, .toolbar-status")).toHaveLength(1);
    expect(root.querySelector(inline ? ".media-badge" : ".viewer-heading .toolbar-status")?.textContent).toBe("Loading…");
    const duringLoad = root.querySelector("ring-view-activity-time");
    expect(Boolean(duringLoad)).toBe(inline);
    expect(Boolean(root.querySelector(".dashboard-status .media-badge"))).toBe(inline);
    video.dispatchEvent(new Event("canplay"));
    await flush();
    expect(root.querySelector(".media-badge, .toolbar-status")).toBeNull();
    const age = root.querySelector("ring-view-activity-time");
    if (inline) expect(age).toBe(duringLoad);
    expect(age?.shadowRoot?.querySelector("span")?.textContent?.trim()).toBe("Activity · 3 min. ago");
    expect(age?.shadowRoot?.querySelector("svg")).toBeNull();
    if (!inline) expect(age?.closest(".viewer-heading")).toBeTruthy();
    dialog.hass = { ...hass, states: { ...hass.states, [sensor.entity_id]: { ...sensor, state: "unavailable" } } };
    await flush();
    expect(root.querySelector(".media-badge, .subtitle-slot")).toBeNull();
    expect(root.querySelector("h2")).toBe(title);
    expect(root.querySelector("video.video-fallback")).toBe(video);
  });

  it.each(["network", "abort", "decode", "expired", "playing", "other"] as const)(
    "limits direct Ring startup retries before fallback (%s)", async kind => {
      const { dialog, video } = await mount();
      const state = hass.states["camera.recording"]!;
      dialog.hass = {
        ...hass,
        entities: { "camera.recording": { entity_id: state.entity_id, platform: kind === "other" ? "other" : "ring" } },
        states: { ...hass.states, "camera.recording": kind === "expired" ? {
          ...state, attributes: { video_url: "https://example.test/clip.mp4?X-Amz-Date=20200101T010000Z&X-Amz-Expires=60" },
        } : state },
      };
      await flush();
      const first = video();
      if (kind === "playing") {
        first.dispatchEvent(new Event("canplay"));
        await flush();
      }
      Object.defineProperty(first, "error", { value: { code: kind === "abort" ? 1 : kind === "decode" ? 3 : 2 } });
      first.dispatchEvent(new Event("error"));
      await flush();
      if (kind === "network") {
        expect(video()).not.toBe(first);
        video().dispatchEvent(new Event("error"));
        await flush();
      }
      expect(video()).toBeNull();
      expect(dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")).not.toBeNull();
    },
  );

  it("hides native video chrome until the recording can play", async () => {
    const { dialog, video } = await mount();
    expect(video().classList.contains("pending")).toBe(true);
    expect(dialog.shadowRoot!.querySelector(".spinner")).toBeNull();
    expect(dialog.shadowRoot!.querySelector(".toolbar-status")?.textContent).toBe("Loading…");

    video().dispatchEvent(new Event("canplay"));
    await flush();

    expect(video().classList.contains("pending")).toBe(false);
    expect(dialog.shadowRoot!.querySelector(".toolbar-status")).toBeNull();
    expect(dialog.shadowRoot!.querySelector(".spinner")).toBeNull();
  });

  it("plays a ready Ring-MQTT recording URL with a camera poster", async () => {
    const { dialog, hass: mqttHass } = await mountRingMqtt(
      "https://example.test/mqtt-recording.mp4",
    );
    const video = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    expect(video?.src).toBe("https://example.test/mqtt-recording.mp4");
    expect(video?.poster).toContain("/snapshot.jpg");
    expect(dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
    expect(mqttHass.callService).not.toHaveBeenCalled();
  });

  it("automatically selects the newest Ring-MQTT event category before playback", async () => {
    const mqttHass = ringMqttHass("https://example.test/ding.mp4");
    mqttHass.states["select.front_door_events"]!.attributes.options = [
      "Ding 1",
      "On-demand 1",
      "On-demand 1 (Transcoded)",
    ];
    mqttHass.states["sensor.last_activity"] = {
      entity_id: "sensor.last_activity",
      state: "2026-09-15T10:46:18Z",
      attributes: {
        category: "on_demand",
        recording_status: "ready",
      },
    };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        recording_selection: "newest",
        live_entity: "camera.live",
        last_activity_entity: "sensor.last_activity",
      }),
    });
    await flush();

    expect(mqttHass.callService).toHaveBeenCalledWith(
      "select",
      "select_option",
      { option: "On-demand 1" },
      { entity_id: "select.front_door_events" },
    );
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();

    dialog.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        "select.front_door_events": {
          ...mqttHass.states["select.front_door_events"]!,
          state: "On-demand 1",
          attributes: {
            ...mqttHass.states["select.front_door_events"]!.attributes,
            eventId: "event-2",
            recordingUrl: "https://example.test/on-demand.mp4",
          },
        },
      },
    };
    await flush();
    expect(dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src)
      .toBe("https://example.test/on-demand.mp4");
  });

  it("keeps the current Ring-MQTT event when manual selection is configured", async () => {
    const mqttHass = ringMqttHass("https://example.test/ding.mp4");
    mqttHass.states["select.front_door_events"]!.attributes.options = [
      "Ding 1",
      "On-demand 1",
    ];
    mqttHass.states["sensor.last_activity"] = {
      entity_id: "sensor.last_activity",
      state: "2026-09-15T10:46:18Z",
      attributes: { category: "on_demand", recording_status: "ready" },
    };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        recording_selection: "selected",
        live_entity: "camera.live",
        last_activity_entity: "sensor.last_activity",
      }),
    });
    await flush();

    expect(mqttHass.callService).not.toHaveBeenCalled();
    expect(dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src)
      .toBe("https://example.test/ding.mp4");
  });

  it("does not reselect direct video after a newest-event transcode", async () => {
    const h = ringMqttHass("https://example.test/a.mp4");
    const id = "select.front_door_events";
    h.states[id]!.attributes.options = ["Ding 1", "Ding 1 (Transcoded)"];
    h.states["sensor.last_activity"] = {
      entity_id: "sensor.last_activity", state: "2026-09-15T10:00:00Z",
      attributes: { category: "ding", recording_status: "ready" },
    };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = h;
    document.body.append(dialog);
    dialog.showDialog({ mode: "last_recording", config: normalizeConfig({
      recording_entity: id, live_entity: "camera.live", last_activity_entity: "sensor.last_activity",
    }) });
    await vi.advanceTimersByTimeAsync(1_251);
    const video = () => dialog.shadowRoot!.querySelector<HTMLVideoElement>(".video-fallback");
    for (let i = 0; i < 2; i++) {
      video()!.dispatchEvent(new Event("error"));
      await flush();
    }
    const change = async (state: string) => {
      dialog.hass = { ...h, states: { ...h.states, [id]: {
        ...h.states[id]!, state, attributes: { ...h.states[id]!.attributes, recordingUrl: "https://example.test/b.mp4" },
      } } };
      await flush();
    };
    await change("Motion 3");
    expect(video()).toBeNull();
    await change("Ding 1 (Transcoded)");
    expect(video()?.src).toContain("b.mp4");
    expect(h.callService).toHaveBeenCalledTimes(2);
  });

  it("reselects slot 1 when a newer event arrives in the same category", async () => {
    const mqttHass = ringMqttHass("https://example.test/ding-1.mp4");
    mqttHass.states["select.front_door_events"]!.attributes.options = ["Ding 1"];
    mqttHass.states["sensor.last_activity"] = {
      entity_id: "sensor.last_activity",
      state: "2026-09-15T10:00:00Z",
      attributes: { category: "ding", recording_status: "ready" },
    };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        recording_selection: "newest",
        live_entity: "camera.live",
        last_activity_entity: "sensor.last_activity",
      }),
    });
    await flush();
    await vi.advanceTimersByTimeAsync(1_250);
    await dialog.updateComplete;
    expect(mqttHass.callService).toHaveBeenCalledTimes(1);
    expect(dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src)
      .toBe("https://example.test/ding-1.mp4");

    dialog.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        "sensor.last_activity": {
          ...mqttHass.states["sensor.last_activity"]!,
          state: "2026-09-15T10:01:00Z",
        },
      },
    };
    await flush();
    expect(mqttHass.callService).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_251);
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
    const id = "select.front_door_events";
    const original = dialog.hass!.states[id]!;
    for (const partial of [{ eventId: "event-2" }, { recordingUrl: "https://example.test/ding-2.mp4" }]) {
      dialog.hass = { ...dialog.hass!, states: { ...dialog.hass!.states,
        [id]: { ...original, attributes: { ...original.attributes, ...partial } } } };
      await flush();
      expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
    }

    dialog.hass = {
      ...dialog.hass,
      states: {
        ...dialog.hass!.states,
        "select.front_door_events": {
          ...dialog.hass!.states["select.front_door_events"]!,
          attributes: {
            ...dialog.hass!.states["select.front_door_events"]!.attributes,
            eventId: "event-2",
            recordingUrl: "https://example.test/ding-2.mp4",
          },
        },
      },
    };
    await flush();
    expect(dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src)
      .toBe("https://example.test/ding-2.mp4");
  });

  it("does not accept an unchanged old URL while the newest event is processing", async () => {
    const mqttHass = ringMqttHass("https://example.test/old-ding.mp4");
    mqttHass.states["select.front_door_events"]!.attributes.options = ["Ding 1"];
    mqttHass.states["sensor.last_activity"] = {
      entity_id: "sensor.last_activity",
      state: "2026-09-15T10:02:00Z",
      attributes: { category: "ding", recording_status: "processing" },
    };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        live_entity: "camera.live",
        last_activity_entity: "sensor.last_activity",
      }),
    });
    await flush();
    await vi.advanceTimersByTimeAsync(1_250);
    await dialog.updateComplete;

    expect(mqttHass.callService).toHaveBeenCalledTimes(1);
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
    expect(dialog.shadowRoot?.textContent).toContain(
      "Preparing the newest Ring-MQTT recording",
    );
  });

  it("reloads a stable camera poster URL when the recording event changes", async () => {
    const dialog = document.createElement("ring-view-dialog");
    const initialHass: HomeAssistant = {
      ...hass,
      states: {
        ...hass.states,
        "camera.recording": {
          ...hass.states["camera.recording"]!,
          attributes: {
            ...hass.states["camera.recording"]!.attributes,
            entity_picture: "/api/camera_proxy/camera.recording?token=stable",
            last_video_id: "event-1",
          },
        },
      },
    };
    dialog.hass = initialHass;
    document.body.append(dialog);
    dialog.showDialog({ mode: "last_recording", config });
    await flush();

    const poster = () => dialog.shadowRoot
      ?.querySelector<HTMLImageElement>(".media-frame > img.poster")
      ?.getAttribute("src");
    const firstPoster = poster();
    expect(firstPoster).toContain("ring_view_media=last_video_id%3Aevent-1");

    dialog.hass = {
      ...initialHass,
      states: {
        ...initialHass.states,
        "camera.recording": {
          ...initialHass.states["camera.recording"]!,
          attributes: {
            ...initialHass.states["camera.recording"]!.attributes,
            last_video_id: "event-2",
          },
        },
      },
    };
    await flush();

    expect(poster()).toContain("ring_view_media=last_video_id%3Aevent-2");
    expect(poster()).not.toBe(firstPoster);
  });

  it("requests and waits for a fresh Ring-MQTT URL before mounting playback", async () => {
    const { dialog, hass: mqttHass } = await mountRingMqtt("<Recording Not Found>");
    expect(mqttHass.callService).toHaveBeenCalledWith(
      "select",
      "select_option",
      { option: "Ding 1" },
      { entity_id: "select.front_door_events" },
    );
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
    expect(dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
    expect(dialog.shadowRoot?.querySelector(".toolbar-status")?.textContent).toBe("Loading…");
    expect(dialog.shadowRoot?.querySelector(".sr-only[aria-live]")?.textContent).toContain("Refreshing");

    dialog.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        "select.front_door_events": {
          ...mqttHass.states["select.front_door_events"]!,
          attributes: {
            eventId: "event-1",
            recordingUrl: "https://example.test/fresh-recording.mp4",
          },
        },
      },
    };
    await flush();

    expect(
      dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src,
    ).toBe("https://example.test/fresh-recording.mp4");
  });

  it("reports a refresh timeout without trying to render a select as a camera", async () => {
    const { dialog } = await mountRingMqtt("<Transcoding in Progress>");
    await vi.advanceTimersByTimeAsync(70_000);
    await dialog.updateComplete;
    expect(dialog.shadowRoot?.textContent).toContain(
      "Ring-MQTT did not provide a fresh recording URL in time.",
    );
    expect(dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
  });

  it("remounts once, refreshes once, then reports a Ring-MQTT playback failure", async () => {
    const { dialog, hass: mqttHass } = await mountRingMqtt(
      "https://example.test/first-recording.mp4",
    );
    const first = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    first?.dispatchEvent(new Event("error"));
    await flush();
    const remount = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    expect(remount).not.toBe(first);
    expect(mqttHass.callService).not.toHaveBeenCalled();

    remount?.dispatchEvent(new Event("error"));
    await flush();
    expect(mqttHass.callService).toHaveBeenCalledTimes(1);
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();

    dialog.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        "select.front_door_events": {
          ...mqttHass.states["select.front_door_events"]!,
          attributes: {
            eventId: "event-1",
            recordingUrl: "https://example.test/refreshed-recording.mp4",
          },
        },
      },
    };
    await flush();
    const refreshed = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    refreshed?.dispatchEvent(new Event("error"));
    await flush();
    const refreshedRemount = dialog.shadowRoot
      ?.querySelector<HTMLVideoElement>(".video-fallback");
    expect(refreshedRemount).not.toBe(refreshed);
    refreshedRemount?.dispatchEvent(new Event("error"));
    await flush();

    expect(mqttHass.callService).toHaveBeenCalledTimes(1);
    expect(dialog.shadowRoot?.textContent).toContain(
      "The selected Ring-MQTT recording could not be played.",
    );
    expect(dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
  });

  it("retries the still-valid URL after Ring-MQTT republishes no change", async () => {
    const { dialog, hass: mqttHass } = await mountRingMqtt(
      "https://example.test/still-valid.mp4",
    );
    dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")
      ?.dispatchEvent(new Event("error"));
    await flush();
    dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")
      ?.dispatchEvent(new Event("error"));
    await flush();
    expect(mqttHass.callService).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1_250);
    await dialog.updateComplete;
    expect(
      dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src,
    ).toBe("https://example.test/still-valid.mp4");
    expect(dialog.shadowRoot?.textContent).not.toContain(
      "did not provide a fresh recording URL",
    );
  });

  it("starts the direct recording on iPhone without overriding fullscreen audio", async () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    );
    const mqttHass = ringMqttHass("https://example.test/direct-recording.mp4");
    mqttHass.states["select.front_door_events"]!.attributes.options = [
      "Ding 1",
      "Ding 1 (Transcoded)",
    ];
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        live_entity: "camera.live",
        recording_muted: false,
      }),
    });
    await flush();

    expect(mqttHass.callService).not.toHaveBeenCalled();
    const video = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    expect(video?.src).toBe("https://example.test/direct-recording.mp4");
    expect(video?.muted).toBe(false);
    video!.dispatchEvent(new Event("canplay"));
    await flush();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);

    video!.muted = false;
    video!.dispatchEvent(new Event("volumechange"));
    await dialog.updateComplete;
    expect(video?.muted).toBe(false);
  });

  it("applies the explicit fullscreen recording mute setting", async () => {
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        recording_muted: true,
      }),
    });
    await flush();

    const video = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    expect(video?.muted).toBe(true);
    video!.dispatchEvent(new Event("canplay"));
    await flush();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(dialog.shadowRoot?.textContent).toContain("The recording is ready. Enable sound in the video controls if needed.");
  });

  it.each([
    [true, true],
    [false, false],
  ] as const)("applies dashboard_recording_muted=%s in the interactive card", async (
    dashboardRecordingMuted,
    expectedMuted,
  ) => {
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showInline({
      mode: "last_recording",
      start: "last_recording",
      config: normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        dashboard_behavior: "interactive",
        dashboard_recording_muted: dashboardRecordingMuted,
      }),
    });
    dialog.setInlineVisible(true);
    await flush();

    expect(
      dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.muted,
    ).toBe(expectedMuted);
  });

  it("keeps a manually started iPhone recording audible", async () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    );
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        autoplay_recording: false,
      }),
    });
    await flush();

    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
    dialog.shadowRoot?.querySelector<HTMLButtonElement>(".initial-start-surface")?.click();
    await flush();

    const video = dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback");
    expect(video?.muted).toBe(false);
    video!.dispatchEvent(new Event("canplay"));
    await flush();
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(video?.muted).toBe(false);
  });

  it("locks direct recording playback to normal speed", async () => {
    const { video } = await mount();
    const recording = video();

    recording.defaultPlaybackRate = 2;
    recording.playbackRate = 2;
    recording.dispatchEvent(new Event("ratechange"));
    await flush();

    expect(recording.defaultPlaybackRate).toBe(1);
    expect(recording.playbackRate).toBe(1);
  });

  it("falls back from a rejected direct Ring URL to the matching transcoded event", async () => {
    const mqttHass = ringMqttHass("https://example.test/direct-recording.mp4");
    mqttHass.states["select.front_door_events"]!.attributes.options = [
      "Ding 1",
      "Ding 1 (Transcoded)",
    ];
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        live_entity: "camera.live",
      }),
    });
    await flush();

    dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")
      ?.dispatchEvent(new Event("error"));
    await flush();
    dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")
      ?.dispatchEvent(new Event("error"));
    await flush();

    expect(mqttHass.callService).toHaveBeenCalledTimes(1);
    expect(mqttHass.callService).toHaveBeenCalledWith(
      "select",
      "select_option",
      { option: "Ding 1 (Transcoded)" },
      { entity_id: "select.front_door_events" },
    );
    expect(dialog.shadowRoot?.textContent).toContain(
      "Preparing a compatible Ring-MQTT recording",
    );
  });

  it("refreshes an expired signed Ring-MQTT URL before trying playback", async () => {
    const { dialog, hass: mqttHass } = await mountRingMqtt(
      "https://example.test/expired.mp4?X-Amz-Date=20200101T000000Z&X-Amz-Expires=60",
    );
    expect(mqttHass.callService).toHaveBeenCalledTimes(1);
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
  });

  it("surfaces a Ring-MQTT refresh service failure immediately", async () => {
    const mqttHass = ringMqttHass();
    mqttHass.callService = vi.fn().mockRejectedValue(new Error("service failed"));
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        live_entity: "camera.live",
      }),
    });
    await flush();

    expect(dialog.shadowRoot?.textContent).toContain(
      "Home Assistant could not refresh the Ring-MQTT recording URL.",
    );
  });

  it("times out even when the Home Assistant service promise never settles", async () => {
    const mqttHass = ringMqttHass();
    mqttHass.callService = vi.fn(() => new Promise(() => undefined));
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        live_entity: "camera.live",
      }),
    });
    await flush();
    await vi.advanceTimersByTimeAsync(70_000);
    await dialog.updateComplete;

    expect(dialog.shadowRoot?.textContent).toContain(
      "Ring-MQTT did not provide a fresh recording URL in time.",
    );
  });

  it("keeps native controls and the configured audio when audible autoplay is rejected", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(
      new DOMException("Gesture required", "NotAllowedError"),
    );
    const { dialog, video } = await mount();
    video().dispatchEvent(new Event("canplay"));
    await flush();

    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    expect(video().muted).toBe(false);
    expect(video().controls).toBe(true);
    expect(video().classList.contains("pending")).toBe(false);
    expect(dialog.shadowRoot?.querySelector('[role="alert"]')).toBeNull();
    expect(dialog.shadowRoot?.textContent).not.toContain("Recording unavailable");

    video().dispatchEvent(new Event("play"));
    await dialog.updateComplete;
    expect(dialog.shadowRoot?.textContent).toContain(
      "Last recording loaded. Audio is available.",
    );
  });

  it("never passes an unrecognized select source to the camera renderer", async () => {
    const mqttHass = ringMqttHass();
    mqttHass.entities = {
      ...mqttHass.entities,
      "select.front_door_events": {
        entity_id: "select.front_door_events",
        platform: "template",
      },
    };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = mqttHass;
    document.body.append(dialog);
    dialog.showDialog({
      mode: "last_recording",
      config: normalizeConfig({
        recording_entity: "select.front_door_events",
        live_entity: "camera.live",
      }),
    });
    await flush();

    expect(dialog.shadowRoot?.textContent).toContain(
      "This select entity does not expose a playable recording URL",
    );
    expect(dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
  });

  it("cancels a pending recording refresh when switching to Live", async () => {
    const { dialog, hass: mqttHass } = await mountRingMqtt();
    dialog.shadowRoot?.querySelector<HTMLButtonElement>("#ring-view-tab-live")?.click();
    await flush();

    dialog.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        "select.front_door_events": {
          ...mqttHass.states["select.front_door_events"]!,
          attributes: {
            eventId: "event-2",
            recordingUrl: "https://example.test/late-recording.mp4",
          },
        },
      },
    };
    await flush();
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();
    expect(dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter")).not.toBeNull();
  });

  it("does not mount a late recording while hidden and resumes from fresh state", async () => {
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { dialog, hass: mqttHass } = await mountRingMqtt();
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();

    dialog.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        "select.front_door_events": {
          ...mqttHass.states["select.front_door_events"]!,
          attributes: {
            eventId: "event-2",
            recordingUrl: "https://example.test/while-hidden.mp4",
          },
        },
      },
    };
    await flush();
    expect(dialog.shadowRoot?.querySelector(".video-fallback")).toBeNull();

    visibility.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(
      dialog.shadowRoot?.querySelector<HTMLVideoElement>(".video-fallback")?.src,
    ).toBe("https://example.test/while-hidden.mp4");
  });

  it("keeps paused recording controls visible", async () => {
    const { dialog, video } = await mount();
    video().dispatchEvent(new Event("canplay"));
    await flush();

    video().dispatchEvent(new Event("pause"));
    await vi.advanceTimersByTimeAsync(5_000);
    await dialog.updateComplete;
    expect(video().controls).toBe(true);
    expect(video().classList.contains("controls-hidden")).toBe(false);
  });

  it("keeps ended recording controls visible", async () => {
    const { dialog, video } = await mount();
    video().dispatchEvent(new Event("canplay"));
    await flush();
    video().currentTime = 24;

    video().dispatchEvent(new Event("ended"));
    await dialog.updateComplete;
    expect(
      dialog.shadowRoot!.querySelector("#ring-view-tab-recording")?.getAttribute("aria-selected"),
    ).toBe("true");
    await vi.advanceTimersByTimeAsync(5_000);
    await dialog.updateComplete;
    expect(video().controls).toBe(true);
    expect(video().classList.contains("controls-hidden")).toBe(false);
  });

  it("recognizes each replacement recording after repeated app backgrounding", async () => {
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { dialog, video } = await mount();
    video().dispatchEvent(new Event("canplay"));
    await flush();
    expect(dialog.shadowRoot!.querySelector(".state-layer")).toBeNull();

    for (let cycle = 0; cycle < 2; cycle += 1) {
      const previous = video();
      visibility.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
      expect(previous.isConnected).toBe(false);
      visibility.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      await flush();
      const replacement = video();
      expect(replacement).not.toBe(previous);
      replacement.dispatchEvent(new Event("canplay"));
      replacement.dispatchEvent(new Event("canplay"));
      await vi.advanceTimersByTimeAsync(25_000);
      expect(dialog.shadowRoot!.querySelector(".state-layer")).toBeNull();
      expect(video()).toBe(replacement);
    }
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(3);
  });

  it.each(["resolve", "reject"] as const)("ignores a late recording %s after switching to Live", async (settlement) => {
    let resolve!: () => void;
    let reject!: (reason: Error) => void;
    vi.mocked(HTMLMediaElement.prototype.play).mockReturnValueOnce(new Promise<void>((yes, no) => {
      resolve = yes;
      reject = no;
    }));
    const { dialog, video } = await mount();
    const previous = video();
    previous.dispatchEvent(new Event("canplay"));
    dialog.shadowRoot!.querySelector<HTMLButtonElement>("#ring-view-tab-live")!.click();
    await flush();
    const live = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!;
    expect(previous.isConnected).toBe(false);
    if (settlement === "resolve") resolve();
    else reject(new Error("Old recording stopped"));
    await flush();
    expect(live.classList.contains("pending")).toBe(true);
    // The old promise must not cancel Live's timeout or mark it ready.
    await vi.advanceTimersByTimeAsync(45_000);
    expect(dialog.shadowRoot!.querySelector('[role="alert"]')).not.toBeNull();
  });

  it.each(["resolve", "reject"] as const)("ignores an old recording play %s after reopening the dialog", async (settlement) => {
    let resolve!: () => void;
    let reject!: (reason: Error) => void;
    const play = vi.mocked(HTMLMediaElement.prototype.play);
    play.mockReturnValueOnce(new Promise<void>((yes, no) => { resolve = yes; reject = no; }));
    const { dialog, video } = await mount();
    video().dispatchEvent(new Event("canplay"));
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    dialog.close();
    await flush();
    dialog.showDialog({ mode: "last_recording", config });
    await flush();
    const replacement = video();
    if (settlement === "resolve") resolve();
    else reject(new Error("Old playback stopped"));
    await flush();
    expect(video()).toBe(replacement);
    replacement.dispatchEvent(new Event("canplay"));
    await vi.advanceTimersByTimeAsync(25_000);
    expect(play).toHaveBeenCalledTimes(2);
    expect(video()).toBe(replacement);
    expect(dialog.shadowRoot!.querySelector(".state-layer")).toBeNull();
  });
});
