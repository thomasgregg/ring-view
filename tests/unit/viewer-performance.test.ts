import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/index";
import "../../src/ring-view-editor";
import { resolveCard } from "../../src/utilities/camera-resolver";
import { viewerInputsChanged } from "../../src/utilities/viewer-inputs";
import { PlaybackController } from "../../src/controllers/playback";
import type { HomeAssistant } from "../../src/types";
import { TestCameraStream } from "../setup";

function household(): HomeAssistant {
  return {
    language: "en", hassUrl: path => path ?? "", callWS: async () => ({}) as never,
    states: {
      "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
      "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: { last_video_id: "1" } },
      "sensor.last": { entity_id: "sensor.last", state: "2026-10-12T10:00:00Z", attributes: {} },
    },
    entities: {
      "camera.live": { entity_id: "camera.live", platform: "ring", device_id: "front" },
      "camera.clip": { entity_id: "camera.clip", platform: "ring", device_id: "front" },
      "sensor.last": { entity_id: "sensor.last", platform: "ring", device_id: "front", translation_key: "last_recording" },
    },
  };
}

function change(h: HomeAssistant, id = "sensor.weather", state = "1"): HomeAssistant {
  return { ...h, states: { ...h.states, [id]: { entity_id: id, attributes: {}, state } } };
}

const input = { entity: "camera.live" };
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

afterEach(() => {
  document.body.replaceChildren();
  history.replaceState(null, "", "/");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("viewer update cost and teardown", () => {
  it("does not enumerate the registry or rerender on unrelated sensor traffic after warmup", async () => {
    const h = household();
    const scans = vi.fn(Reflect.ownKeys);
    h.entities = new Proxy(h.entities!, { ownKeys: target => scans(target) });
    const card = document.createElement("ring-view");
    card.hass = h;
    card.setConfig(input);
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = h;
    const editor = document.createElement("ring-view-editor");
    editor.hass = h;
    editor.setConfig(input);
    const views = [card, dialog, editor];
    document.body.append(...views);
    dialog.showDialog({ config: resolveCard(input, h), mode: "live" });
    await flush();
    for (const view of views) view.hass = change(h);
    await flush();
    const form = editor.shadowRoot!.querySelector("ha-form") as HTMLElement & { hass: HomeAssistant };
    const renders = views.map(view => vi.spyOn(view as unknown as { render(): unknown }, "render"));
    scans.mockClear();
    for (let i = 0; i < 30; i++) {
      const next = change(h, "sensor.weather", String(i));
      for (const view of views) view.hass = next;
      await flush();
      expect(form.hass).toBe(next);
    }
    expect(scans).not.toHaveBeenCalled();
    for (const render of renders) expect(render).not.toHaveBeenCalled();
    for (const view of views) view.hass = { ...h, language: "fr" };
    await flush();
    for (const render of renders) expect(render).toHaveBeenCalled();
    dialog.close();
  });

  it("observes late timestamps, lock and contact states, and registry replacement", () => {
    const h = household();
    const cfg = resolveCard({ ...input, door_entity: "lock.front", door_contact_entity: "binary_sensor.front" }, h);
    expect(viewerInputsChanged(h, change(h), cfg)).toBe(false);
    for (const id of ["sensor.last", "lock.front", "binary_sensor.front", "camera.clip", "camera.live"]) {
      expect(viewerInputsChanged(h, change(h, id), cfg)).toBe(true);
    }
    const next = { ...h, entities: { ...h.entities, "sensor.late": {
      entity_id: "sensor.late", device_id: "front", platform: "ring",
    } } };
    expect(viewerInputsChanged(h, next, cfg)).toBe(true);
    expect(viewerInputsChanged(next, change(next, "sensor.late"), cfg)).toBe(true);
  });

  it("includes the motion siblings of an Event Select activity source", () => {
    const h = household();
    for (const id of ["binary_sensor.ding", "binary_sensor.motion"]) {
      h.entities![id] = { entity_id: id, device_id: "other", platform: "mqtt" };
    }
    const cfg = { ...resolveCard(input, h), last_activity_entity: "binary_sensor.ding", recording_entity: "select.events" };
    expect(viewerInputsChanged(h, change(h, "binary_sensor.motion"), cfg)).toBe(true);
    expect(viewerInputsChanged(h, change(h), cfg)).toBe(false);
  });

  it("discovers an unregistered camera during a burst, then stops inventory checks on removal", async () => {
    vi.useFakeTimers();
    const h = household();
    const editor = document.createElement("ring-view-editor");
    editor.hass = h;
    editor.setConfig(input);
    document.body.append(editor);
    await flush();
    const next = change(h, "camera.late");
    editor.hass = next;
    await flush();
    await vi.advanceTimersByTimeAsync(500);
    editor.hass = change(next);
    await flush();
    await vi.advanceTimersByTimeAsync(501);
    const form = editor.shadowRoot!.querySelector("ha-form") as HTMLElement & { schema: unknown };
    expect(JSON.stringify(form.schema)).toContain("camera.late");
    editor.hass = change(next);
    await flush();
    editor.remove();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not reinstall observers or visibility listeners after removal with a queued config", async () => {
    const observe = vi.fn();
    vi.stubGlobal("IntersectionObserver", class { observe = observe; disconnect() {} });
    const listeners = vi.spyOn(document, "addEventListener");
    const card = document.createElement("ring-view");
    card.hass = household();
    card.setConfig(input);
    document.body.append(card);
    await flush();
    expect(observe).toHaveBeenCalled();
    observe.mockClear();
    listeners.mockClear();
    card.setConfig({ ...input, name: "Updated" });
    card.remove();
    await flush();
    expect(observe).not.toHaveBeenCalled();
    expect(listeners.mock.calls.some(([name]) => name === "visibilitychange")).toBe(false);
    document.body.append(card);
    await flush();
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it("stops a queued activity tick on removal and resumes exactly once on reconnect", async () => {
    vi.useFakeTimers();
    const time = document.createElement("ring-view-activity-time");
    time.hass = household();
    time.entityId = "sensor.last";
    const tick = vi.fn();
    time.addEventListener("ring-view-activity-tick", tick);
    document.body.append(time);
    await flush();
    time.hass = change(time.hass);
    time.remove();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick).not.toHaveBeenCalled();
    document.body.append(time);
    await flush();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it("cancels a queued Event Select service request before dispatch", async () => {
    const h = household();
    h.callService = vi.fn();
    const player = new PlaybackController(() => h);
    const result = player.select(h, "select.events", "Ding 1", true, false);
    player.finish("cancelled");
    expect(await result).toBe("cancelled");
    expect(h.callService).not.toHaveBeenCalled();
  });

  it("releases the native stream after every cycle with unrelated HA updates", async () => {
    const dialog = document.createElement("ring-view-dialog");
    const h = household();
    dialog.hass = h;
    const config = resolveCard(input, h);
    document.body.append(dialog);
    for (let i = 0; i < 100; i++) {
      dialog.showDialog({ config, mode: "live" });
      await flush();
      expect(TestCameraStream.active).toBe(1);
      const adapter = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter");
      dialog.hass = change(h, "sensor.weather", String(i));
      await flush();
      expect(dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")).toBe(adapter);
      dialog.close();
      await flush();
      expect(TestCameraStream.active).toBe(0);
    }
  });
});
