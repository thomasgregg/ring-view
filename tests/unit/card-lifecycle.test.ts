import { version } from "../../package.json";
import { resolveCard } from "../../src/utilities/camera-resolver";
import samplePoster from "../../demo/camera-preview.webp?inline";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/index";
import type { HomeAssistant, HassEntity, RingViewConfig } from "../../src/types";
import type { RingView } from "../../src/ring-view";
import { RingViewDialog } from "../../src/ring-view-dialog";
import type { RingViewNativeCameraAdapter } from "../../src/media/native-camera-adapter";
import { TestCameraStream } from "../setup";

const camera = (id: string, features: number): HassEntity => ({
  entity_id: id,
  state: "idle",
  attributes: {
    friendly_name: id,
    entity_picture: "/image.jpg",
    supported_features: features,
  },
});

const hass: HomeAssistant = {
  entities: {
    "camera.recording": {
      entity_id: "camera.recording",
      platform: "ring",
    },
    "camera.live": { entity_id: "camera.live", platform: "ring" },
  },
  states: {
    "camera.recording": camera("camera.recording", 0),
    "camera.live": camera("camera.live", 2),
  },
  hassUrl: (path = "") => path,
  callWS: async () => ({}) as never,
};

async function mount(): Promise<RingView> {
  const card = document.createElement("ring-view");
  card.setConfig({ recording_entity: "camera.recording", live_entity: "camera.live" });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  return card;
}

async function flush(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function getDialog(): RingViewDialog | null {
  return document.body.querySelector<RingViewDialog>("ring-view-dialog");
}

describe("card stream lifecycle", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(["live", "recording", "still"])("opens a standalone %s camera without phantom modes", async role => {
    const id = "camera.front";
    const card = document.createElement("ring-view");
    card.setConfig({ entity: id, show_name: true, show_snapshot_button: true });
    const state = camera(id, role === "live" ? 2 : 0);
    if (role === "recording") state.attributes.video_url = "https://example.test/clip.mp4";
    card.hass = { ...hass, states: { [id]: state }, entities: { [id]: { entity_id: id, platform: "custom" } } };
    document.body.append(card);
    await card.updateComplete;
    expect(TestCameraStream.active).toBe(0);
    const preview = card.shadowRoot!.querySelector<HTMLElement>(".preview")!;
    expect(preview.textContent).toContain(id);
    preview.click();
    await flush();
    const dialog = getDialog()!;
    const root = dialog.shadowRoot!;
    expect(root.querySelector("[role=tablist], [role=tabpanel]")).toBeNull();
    expect(!!root.querySelector(".video-fallback")).toBe(role === "recording");
    expect(!!root.querySelector(".snapshot-camera")).toBe(role === "live");
    expect(TestCameraStream.active).toBe(role === "live" ? 1 : 0);
    if (role === "still") expect(root.querySelector("img.poster")?.getAttribute("src")).toContain("image.jpg");
    dialog.close();
    await flush();
    expect(TestCameraStream.active).toBe(0);
  });

  it("remains inert when YAML disables every available role and recovers after discovery", async () => {
    const id = "camera.front";
    const card = document.createElement("ring-view");
    card.setConfig({ entity: id, snapshot_entity: false });
    const callWS = vi.fn(async () => ({}) as never);
    card.hass = { ...hass, callWS, states: { [id]: camera(id, 0) },
      entities: { [id]: { entity_id: id, platform: "custom" } } };
    document.body.append(card);
    await card.updateComplete;
    await flush();
    expect(card.shadowRoot!.querySelector("ha-alert")?.textContent).toContain("Advanced camera settings");
    expect(card.shadowRoot!.querySelector(".preview, img, ring-view-dialog")).toBeNull();
    expect(callWS).not.toHaveBeenCalled();
    card.hass = { ...card.hass, states: { [id]: camera(id, 2) } };
    await card.updateComplete;
    expect(card.shadowRoot!.querySelector("ha-alert")).toBeNull();
    expect(card.shadowRoot!.querySelector(".preview")).not.toBeNull();
    expect(TestCameraStream.active).toBe(0);
  });

  it("identifies the loaded bundle on the card without adding a configuration option", async () => {
    const card = await mount();
    expect(card.getAttribute("data-ring-view-version")).toBe(version);
    expect(card.shadowRoot?.textContent).not.toContain(version);
  });

  it("never mounts a camera stream for the dashboard preview", async () => {
    const card = await mount();
    expect(card.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
    expect(card.shadowRoot?.querySelector(".mode-indicator")).toBeNull();
    expect(TestCameraStream.active).toBe(0);
  });

  const dashboardSettings = [false, true].flatMap(dashboard_controls =>
    (["fullscreen", "play"] as const).flatMap(dashboard_tap_action =>
      (["on_demand", "last_recording", "live"] as const).map(start => ({
        dashboard_controls, dashboard_tap_action, dashboard_autoplay: start !== "on_demand",
        opening_view: start === "live" ? "live" as const : "last_recording" as const,
      }))));

  it.each(dashboardSettings)(
    "handles controls=$dashboard_controls, tap=$dashboard_tap_action, autoplay=$dashboard_autoplay, view=$opening_view",
    async settings => {
      const card = document.createElement("ring-view");
      card.setConfig({
        recording_entity: "camera.recording", live_entity: "camera.live",
        show_snapshot_button: true, door_entity: "lock.front_door",
        door_control_location: "dashboard_and_viewer", door_control_visibility: "all_views",
        ...settings,
      });
      card.hass = hass;
      document.body.append(card);
      await flush();

      const controls = settings.dashboard_controls;
      const idle = !settings.dashboard_autoplay;
      const fullscreen = settings.dashboard_tap_action === "fullscreen";
      const inline = card.shadowRoot!.querySelector<RingViewDialog>("ring-view-dialog[inline]");
      expect(TestCameraStream.active).toBe(idle ? 0 : 1);
      if (!controls && idle && fullscreen) {
        expect(inline).toBeNull();
        card.shadowRoot!.querySelector<HTMLElement>(".preview")!.click();
      } else {
        expect(inline?.open).toBe(true);
        const root = inline!.shadowRoot!;
        expect(root.querySelectorAll('[role="tab"]')).toHaveLength(controls ? 2 : 0);
        expect(Boolean(root.querySelector(".expand"))).toBe(controls);
        expect(root.querySelector(".poster")?.getAttribute("data-entity-id"))
          .toBe(settings.opening_view === "live" ? "camera.live" : "camera.recording");
        if (!controls) {
          expect(root.querySelector(".camera-control, .door-action, .talk-action")).toBeNull();
        }
        if (idle && !fullscreen) {
          root.querySelector<HTMLElement>(".initial-start-surface:not(.expand-surface)")!.click();
          await flush();
          expect(TestCameraStream.active).toBe(1);
          expect(getDialog()).toBeNull();
        }
        const expands = fullscreen || !controls;
        expect(Boolean(root.querySelector(".expand-surface"))).toBe(expands);
        root.querySelector<HTMLElement>(expands ? ".expand-surface" : ".expand")!.click();
      }
      await flush();
      expect(getDialog()?.shadowRoot?.querySelectorAll('[role="tab"]')).toHaveLength(2);
      expect(TestCameraStream.active).toBe(1);
    },
  );

  it.each([undefined, "open_viewer"] as const)("keeps a hidden Live start idle for legacy behavior %s", async behavior => {
    const card = document.createElement("ring-view");
    card.setConfig({ recording_entity: "camera.recording", live_entity: "camera.live",
      dashboard_behavior: behavior, dashboard_start: "live" });
    card.hass = hass;
    document.body.append(card);
    await flush();
    expect(card.shadowRoot?.querySelector(".preview")).toBeTruthy();
    expect(TestCameraStream.active).toBe(0);
  });

  it("updates the idle in-card preview without interrupting an active recording", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({ recording_entity: "camera.recording", live_entity: "camera.live",
      dashboard_tap_action: "play", dashboard_controls: true,
      preview_source: "newest", snapshot_entity: "camera.snapshot" });
    const setSnapshot = async (timestamp: number) => {
      card.hass = { ...hass, states: { ...hass.states,
        "camera.recording": { ...camera("camera.recording", 0), attributes: {
          recorded_at: "2026-09-06T12:00:00Z", entity_picture: "/rec.jpg" } },
        "camera.snapshot": { ...camera("camera.snapshot", 0), attributes: {
          timestamp, entity_picture: "/snapshot.jpg" } },
      } };
      await flush();
    };
    document.body.append(card);
    const now = Date.parse("2026-09-06T12:00:00Z") / 1000;
    await setSnapshot(now + 100);
    const root = card.shadowRoot!.querySelector("ring-view-dialog")!.shadowRoot!;
    const poster = () => root.querySelector(".poster")?.getAttribute("data-entity-id");
    expect(poster()).toBe("camera.snapshot");
    await setSnapshot(now - 100);
    expect(poster()).toBe("camera.recording");
    expect(TestCameraStream.active).toBe(0);
    root.querySelector<HTMLElement>(".initial-start-surface")!.click();
    await flush();
    const active = root.querySelector("ring-view-native-camera-adapter");
    expect(active).toBeTruthy();
    await setSnapshot(now + 200);
    expect(poster()).toBe("camera.recording");
    expect(root.querySelector("ring-view-native-camera-adapter")).toBe(active);
  });

  it("never picks a Live camera from another device or an ambiguous pair", () => {
    const cardClass = customElements.get("ring-view") as typeof RingView;
    const devices: HomeAssistant = {
      ...hass,
      entities: {
        "camera.live": { entity_id: "camera.live", platform: "ring", device_id: "back" },
        "camera.recording": { entity_id: "camera.recording", platform: "ring", device_id: "front" },
      },
    };
    expect(resolveCard(cardClass.getStubConfig(devices), devices).recording_entity).toBe("");
    const addLive = (id: string) => {
      devices.entities![id] = { entity_id: id, platform: "ring", device_id: "front" };
      devices.states[id] = camera(id, 2);
    };
    devices.states = { ...hass.states };
    addLive("camera.front");
    const front = { entity: "camera.recording" };
    expect(resolveCard(front, devices).live_entity).toBe("camera.front");
    addLive("camera.other");
    expect(resolveCard(front, devices).live_entity).toBe("");
  });

  it("uses the same defaults in the card picker and respects an explicit source suggestion", () => {
    const devices: HomeAssistant = {
      ...hass,
      entities: {
        "camera.recording": { entity_id: "camera.recording", platform: "ring", device_id: "front" },
        "camera.live": { entity_id: "camera.live", platform: "ring", device_id: "front" },
        "camera.rtsp": { entity_id: "camera.rtsp", platform: "generic", device_id: "front" },
        "camera.photo": { entity_id: "camera.photo", platform: "mqtt", device_id: "front" },
        "select.events": { entity_id: "select.events", platform: "mqtt", device_id: "front" },
      },
      states: {
        ...hass.states,
        "camera.rtsp": camera("camera.rtsp", 2),
        "camera.photo": camera("camera.photo", 0),
        "select.events": { entity_id: "select.events", state: "Ding 1",
          attributes: { recordingUrl: "https://example.test/event.mp4" } },
      },
    };
    const cardClass = customElements.get("ring-view") as typeof RingView;
    const expected = { recording_entity: "camera.recording", live_entity: "camera.live",
      snapshot_entity: "camera.photo" };
    expect(resolveCard(cardClass.getStubConfig(devices), devices)).toMatchObject(expected);
    const suggest = window.customCards!.find(card => card.type === "ring-view")!.getEntitySuggestion as
      (hass: HomeAssistant, entityId: string) => { config: RingViewConfig } | null;
    expect(resolveCard(suggest(devices, "camera.photo")!.config, devices)).toMatchObject(expected);
    expect(resolveCard(suggest(devices, "select.events")!.config, devices)).toMatchObject({ ...expected, recording_entity: "select.events" });
    expect(resolveCard(suggest(devices, "camera.rtsp")!.config, devices)).toMatchObject({ ...expected, live_entity: "camera.rtsp" });
    expect(suggest(devices, "camera.other")).toBeNull();
  });

  it("creates an equivalent Ring-MQTT stub from renamed registry entities", () => {
    const mqttHass: HomeAssistant = {
      ...hass,
      entities: {
        "select.renamed_events": {
          entity_id: "select.renamed_events",
          platform: "mqtt",
          device_id: "front-door",
          unique_id: "083a8804c4c5_event_select",
          original_name: "Event Select",
        },
        "camera.renamed_snapshot": {
          entity_id: "camera.renamed_snapshot",
          platform: "mqtt",
          device_id: "front-door",
          unique_id: "083a8804c4c5_snapshot",
          original_name: "Snapshot",
        },
        "camera.front_door_stream": {
          entity_id: "camera.front_door_stream",
          platform: "generic",
        },
      },
      states: {
        "select.renamed_events": {
          entity_id: "select.renamed_events",
          state: "Ding 1",
          attributes: {
            eventId: "event-1",
            recordingUrl: "https://example.test/event.mp4",
          },
        },
        "camera.renamed_snapshot": camera("camera.renamed_snapshot", 0),
        "camera.front_door_stream": camera("camera.front_door_stream", 2),
      },
    };
    const cardClass = customElements.get("ring-view") as typeof RingView;

    // A single generic stream can belong to a completely unrelated camera.
    expect(resolveCard(cardClass.getStubConfig(mqttHass), mqttHass).live_entity).not.toBe("camera.front_door_stream");
    mqttHass.entities!["camera.front_door_stream"]!.device_id = "front-door";
    expect(resolveCard(cardClass.getStubConfig(mqttHass), mqttHass)).toMatchObject({
      recording_entity: "select.renamed_events",
      live_entity: "camera.front_door_stream",
      snapshot_entity: "camera.renamed_snapshot",
      grid_options: { rows: "auto" },
    });
    expect(cardClass.getStubConfig(hass)).toMatchObject({
      entity: "camera.live",
      grid_options: { rows: "auto" },
    });
  });

  it("enforces a 12-column by 3-row minimum in both dashboard modes", () => {
    for (const dashboardBehavior of ["open_viewer", "interactive"] as const) {
      const card = document.createElement("ring-view");
      card.setConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        dashboard_behavior: dashboardBehavior,
        grid_options: {
          columns: 6,
          rows: 2,
          min_columns: 4,
          min_rows: 1,
          max_columns: 6,
          max_rows: 2,
        },
      });
      expect(card.getGridOptions()).toMatchObject({
        columns: 12,
        rows: 3,
        min_columns: 12,
        min_rows: 3,
        max_columns: 12,
        max_rows: 3,
      });
    }
  });

  it("lets Automatic determine Sections height unless rows were fixed", async () => {
    const card = document.createElement("ring-view");
    document.body.append(card);
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      aspect_ratio: "auto",
    });
    await card.updateComplete;
    expect(card.getGridOptions()).toEqual({
      columns: 12,
      min_columns: 12,
    });
    expect(card.hasAttribute("intrinsic-grid-height")).toBe(true);

    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      aspect_ratio: "auto",
      grid_options: { columns: 12, rows: 4 },
    });
    await card.updateComplete;
    expect(card.getGridOptions()).toMatchObject({ rows: 4, min_rows: 3 });
    expect(card.hasAttribute("intrinsic-grid-height")).toBe(false);

    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      aspect_ratio: "4:3",
      grid_options: { columns: 12, rows: "auto" },
    });
    await card.updateComplete;
    expect(card.getGridOptions()).toEqual({
      columns: 12,
      rows: "auto",
      min_columns: 12,
    });
    expect(card.hasAttribute("intrinsic-grid-height")).toBe(true);
  });

  it("restores an interactive card immediately when the same element reconnects", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      dashboard_behavior: "interactive",
      dashboard_start: "last_recording",
    });
    card.hass = hass;
    const recordingState = card.hass.states["camera.recording"];
    document.body.append(card);
    await card.updateComplete;
    await flush();

    const viewer = card.shadowRoot?.querySelector<RingViewDialog>("ring-view-dialog[inline]");
    expect(viewer?.open).toBe(true);
    expect(viewer?.config?.recording_entity).toBe("camera.recording");
    expect(TestCameraStream.active).toBe(1);

    card.remove();
    await flush();
    expect(viewer?.open).toBe(false);
    expect(TestCameraStream.active).toBe(0);

    document.body.append(card);
    await flush();
    expect(card.hass.states["camera.recording"]).toBe(recordingState);
    expect(viewer?.open).toBe(true);
    expect(viewer?.config?.recording_entity).toBe("camera.recording");
    expect(TestCameraStream.active).toBe(1);
  });

  it("shows the freshest configured still without adding a third viewer tab", async () => {
    const snapshot = {
      ...camera("camera.snapshot", 0),
      attributes: {
        ...camera("camera.snapshot", 0).attributes,
        entity_picture: "/snapshot.jpg",
        timestamp: Date.parse("2026-09-06T12:01:00Z") / 1_000,
      },
    };
    const recording = {
      ...hass.states["camera.recording"]!,
      attributes: {
        ...hass.states["camera.recording"]!.attributes,
        recorded_at: "2026-09-06T12:00:00Z",
      },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: recording.entity_id,
      live_entity: "camera.live",
      snapshot_entity: snapshot.entity_id,
      preview_source: "newest",
    });
    card.hass = {
      ...hass,
      states: { ...hass.states, [recording.entity_id]: recording, [snapshot.entity_id]: snapshot },
    };
    document.body.append(card);
    await card.updateComplete;

    expect(card.shadowRoot?.querySelector<HTMLImageElement>("img")?.getAttribute("src")).toBe(
      "/snapshot.jpg",
    );
    expect(card.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    expect(dialog?.shadowRoot?.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(
      dialog?.shadowRoot
        ?.querySelector("#ring-view-tab-recording")
        ?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("follows snapshot timestamp and recording ID changes received after load", async () => {
    const recording = {
      ...camera("camera.recording", 0),
      attributes: {
        ...camera("camera.recording", 0).attributes,
        entity_picture: "/recording.jpg",
        last_video_id: "recording-1",
      },
    };
    const snapshot = {
      ...camera("camera.snapshot", 0),
      attributes: {
        ...camera("camera.snapshot", 0).attributes,
        entity_picture: "/snapshot.jpg",
        timestamp: 1_780_000_000,
      },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: recording.entity_id,
      live_entity: "camera.live",
      snapshot_entity: snapshot.entity_id,
      preview_source: "newest",
      preview_fallback: "last_recording",
    });
    const initialHass = {
      ...hass,
      states: { ...hass.states, [recording.entity_id]: recording, [snapshot.entity_id]: snapshot },
    };
    card.hass = initialHass;
    document.body.append(card);
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector<HTMLImageElement>("img")?.getAttribute("src")).toBe(
      "/recording.jpg",
    );

    const newerSnapshot = {
      ...snapshot,
      attributes: { ...snapshot.attributes, timestamp: 1_780_000_060 },
    };
    card.hass = {
      ...initialHass,
      states: { ...initialHass.states, [snapshot.entity_id]: newerSnapshot },
    };
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector<HTMLImageElement>("img")?.getAttribute("src")).toBe(
      "/snapshot.jpg",
    );

    const newerRecording = {
      ...recording,
      attributes: { ...recording.attributes, last_video_id: "recording-2" },
    };
    card.hass = {
      ...initialHass,
      states: {
        ...initialHass.states,
        [recording.entity_id]: newerRecording,
        [snapshot.entity_id]: newerSnapshot,
      },
    };
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector<HTMLImageElement>("img")?.getAttribute("src")).toBe(
      "/recording.jpg",
    );
  });

  it("previews the dashboard without starting playback, opening a dialog or issuing actions", async () => {
    const card = document.createElement("ring-view");
    const callService = vi.fn();
    card.hass = { ...hass, callService };
    card.preview = true;
    const options = {
      recording_entity: "camera.recording", live_entity: "camera.live",
      show_name: true, name: "Entrance", dashboard_controls: true,
      two_way_audio: true, show_pip_button: true, show_snapshot_button: true,
      door_entity: "lock.front", door_control_location: "dashboard_only" as const,
      door_control_visibility: "live_only" as const, show_action_button_labels: true,
    };
    card.setConfig({ ...options, default_mode: "last_recording" });
    document.body.append(card);
    await flush();
    const overlay = card.shadowRoot!.querySelector("ring-view-preview-controls")!;
    expect(overlay.hasAttribute("inert")).toBe(true);
    const root = overlay.shadowRoot!;
    expect(root.querySelector("h2")?.textContent).toBe("Entrance");
    expect(root.querySelectorAll(".pip-action, .expand, .mode-button")).toHaveLength(4);
    expect(root.querySelector(".recording")?.getAttribute("aria-selected")).toBe("true");
    expect(root.querySelector(".visitor-controls, .snapshot-camera")).toBeNull();
    card.setConfig({ ...options, dashboard_autoplay: true, opening_view: "live" });
    await flush();
    expect(root.querySelector(".live")?.getAttribute("aria-selected")).toBe("true");
    expect(root.querySelectorAll(".snapshot-camera, .talk-action, .door-action")).toHaveLength(3);
    expect(root.querySelector(".talk-action")?.textContent).toContain("Talk");
    expect(root.querySelector("ring-view-activity-time")).toBeNull();
    for (const control of root.querySelectorAll<HTMLElement>(".camera-control, .mode-button")) {
      control.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      control.click();
    }
    await flush();
    expect(getDialog()).toBeNull();
    expect(card.shadowRoot!.querySelector("ring-view-dialog")).toBeNull();
    expect(TestCameraStream.active).toBe(0);
    expect(callService).not.toHaveBeenCalled();
    card.setConfig({ ...options, default_mode: "live", show_pip_button: false, show_snapshot_button: false,
      show_name: false, show_action_button_labels: false, door_control_location: "viewer_only" });
    await flush();
    expect(root.querySelector("h2, .door-action, .pip-action, .snapshot-camera")).toBeNull();
    expect(root.querySelector(".talk-action")?.textContent?.trim()).toBe("");
    card.setConfig({ ...options, dashboard_controls: false });
    await flush();
    expect(card.shadowRoot!.querySelector("ring-view-preview-controls")).toBeNull();
  });

  it("navigates a card editor mock viewer and simulates a retriggerable 12-second Ding locally", async () => {
    vi.useFakeTimers();
    const editor = document.createElement("hui-dialog-edit-card");
    const card = document.createElement("ring-view");
    const callService = vi.fn();
    const changed = vi.fn();
    const callWS = vi.fn(async (message: Record<string, unknown>) => ({
      path: String(message.path) + "?authSig=test",
    }) as never);
    const settings = {
      recording_entity: "camera.recording", live_entity: "camera.live",
      show_name: true, name: "Entrance", dashboard_controls: true,
      two_way_audio: true, show_snapshot_button: true, door_entity: "lock.front",
    };
    card.hass = { ...hass, callService, callWS };
    card.preview = true;
    card.setConfig(settings);
    card.addEventListener("config-changed", changed);
    editor.attachShadow({ mode: "open" }).append(card);
    document.body.append(editor);
    const tick = async (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    await tick();
    const outer = card.shadowRoot!;
    expect(outer.querySelector("img")?.getAttribute("src")).toContain("/api/camera_proxy/camera.live?authSig=test");
    const overlay = outer.querySelector("ring-view-preview-controls")!;
    expect(overlay.hasAttribute("inert")).toBe(false);
    const root = overlay.shadowRoot!;
    const click = async (selector: string) => {
      root.querySelector<HTMLElement>(selector)!.click();
      await tick();
    };
    expect(root.querySelector(".live")?.getAttribute("aria-selected")).toBe("true");
    expect(root.querySelectorAll(".talk-action, .door-action, .snapshot-camera")).toHaveLength(3);
    expect(window.localStorage.getItem("ring-view:mode:camera.recording|camera.live")).toBeNull();
    const buttons = outer.querySelectorAll<HTMLElement>(".preview-tools ha-button");
    expect([...buttons].map(button => button.textContent?.trim())).toEqual(["Simulate doorbell", "Preview fullscreen"]);
    const simulate = buttons[0]!;
    const fullscreen = buttons[1]!;
    const focus = vi.spyOn(fullscreen, "focus");
    fullscreen.click();
    await tick();
    expect(root.querySelector("dialog[open]")).toBeTruthy();
    await click(".close");
    expect(focus).toHaveBeenCalledOnce();
    expect(root.querySelector(".expand")).toBeTruthy();
    await click(".recording");
    expect(root.querySelector(".talk-action, .door-action, .snapshot-camera")).toBeNull();
    simulate.click();
    await tick(11500);
    expect(root.querySelector(".ring-indicator")).toBeTruthy();
    simulate.click();
    await tick(1000);
    await click(".doorbell-alert-layer button");
    expect(root.querySelector(".doorbell-alert-layer")).toBeNull();
    expect(root.querySelector(".ring-indicator")).toBeTruthy();
    expect(root.querySelector(".snapshot-camera")).toBeTruthy();
    expect(root.querySelector(".talk-action")?.textContent).toContain("Talk");
    expect(root.querySelector(".door-action")?.textContent).toContain("Unlock");
    const checkPreviewActions = () => {
      const icons = root.querySelectorAll<HTMLElement>(".snapshot-camera, .pip-action, .visitor-action");
      expect(icons).toHaveLength(4);
      for (const icon of icons) {
        expect(icon.closest("[inert]")).toBeNull();
        expect(icon.closest('[aria-hidden="true"]')).toBeTruthy();
        expect(icon.tabIndex).toBe(-1);
        expect(icon.title).toBeTruthy();
        icon.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        icon.click();
      }
      expect(root.querySelector("#viewer-menu")).toBeNull();
      expect(callService).not.toHaveBeenCalled();
    };
    checkPreviewActions();
    await tick(11000);
    expect(root.querySelector(".ring-indicator")).toBeNull();
    card.setConfig({ ...settings, show_action_button_labels: false });
    await tick();
    expect(root.querySelector(".visitor-action-dock.icon-only")?.textContent?.trim()).toBe("");
    await click(".recording");
    expect(root.querySelector(".snapshot-camera, .talk-action, .door-action")).toBeNull();
    await click(".live");
    expect(outer.querySelector("img")?.dataset.entityId).toBe("camera.live");
    await click(".expand");
    const poster = outer.querySelector("img")?.getAttribute("src");
    expect(poster).toContain("/api/camera_proxy/camera.live?authSig=test");
    expect(root.querySelector("dialog img")?.getAttribute("src")).toBe(poster);
    for (const [request] of callWS.mock.calls) {
      expect(request.type).toBe("auth/sign_path");
      expect(request.path).toMatch(/^\/api\/camera_proxy\/camera\.(recording|live)$/);
    }
    expect(root.querySelector("dialog[open] .viewer-header .snapshot-camera")).toBeTruthy();
    checkPreviewActions();
    await click(".recording");
    expect(root.querySelector("dialog .snapshot-camera")).toBeNull();
    expect(root.querySelector("dialog img")?.getAttribute("src")).toContain("/api/camera_proxy/camera.recording?");
    await click(".close");
    expect(root.querySelector("dialog")).toBeNull();
    expect(root.querySelector(".recording")?.getAttribute("aria-selected")).toBe("true");
    card.setConfig({ ...settings, dashboard_controls: false });
    await tick();
    expect(root.querySelector(".mode-switch")).toBeNull();
    expect(root.querySelector("h2")?.textContent).toBe("Entrance");
    expect(root.querySelector(".expand")).toBeNull();
    expect(outer.querySelectorAll(".preview-tools ha-button")).toHaveLength(2);
    expect(outer.querySelector(".preview-tools ha-button:last-child")).toBe(fullscreen);
    fullscreen.click();
    await tick();
    expect(root.querySelector("dialog .mode-switch")).toBeTruthy();
    root.querySelector("dialog")!.dispatchEvent(new Event("cancel"));
    await tick();
    expect(root.querySelector("dialog")).toBeNull();
    expect(getDialog()).toBeNull();
    expect(outer.querySelector("ring-view-dialog")).toBeNull();
    expect(TestCameraStream.active).toBe(0);
    expect(callService).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  it("keeps the selected preview mode when HA replaces the card, scoped to one editor", async () => {
    const editor = document.createElement("hui-dialog-edit-card");
    const other = document.createElement("hui-dialog-edit-card");
    document.body.append(editor, other);
    const replace = async (container: HTMLElement, labels: boolean, snapshot: boolean) => {
      const card = document.createElement("ring-view");
      card.hass = hass;
      card.preview = true;
      card.setConfig({
        recording_entity: "camera.recording", live_entity: "camera.live",
        dashboard_controls: true, two_way_audio: true, show_action_button_labels: labels,
        show_snapshot_button: snapshot,
      });
      container.replaceChildren(card);
      await flush();
      return card.shadowRoot!.querySelector("ring-view-preview-controls")!.shadowRoot!;
    };
    const first = await replace(editor, true, false);
    expect(first.querySelector(".talk-action")?.textContent).toContain("Talk");
    first.querySelector<HTMLElement>(".recording")!.click();
    await flush();
    expect((await replace(editor, true, false)).querySelector(".talk-action")).toBeNull();
    expect((await replace(editor, false, false)).querySelector(".icon-only")).toBeTruthy();
    const second = await replace(other, false, false);
    expect(second.querySelector(".talk-action")).toBeTruthy();
    second.querySelector<HTMLElement>(".recording")!.click();
    await flush();
    expect((await replace(other, false, true)).querySelector(".snapshot-camera")).toBeTruthy();
  });

  it.each([
    [{}, false],
    [{ show_snapshot_button: true }, true],
    [{ two_way_audio: true }, true],
    [{ door_entity: "lock.front" }, true],
    [{ door_entity: "lock.front", door_control_location: "viewer_only" }, false],
    [{ door_entity: "lock.front", door_control_visibility: "all_views" }, false],
  ] as const)("only highlights eligible Live features in the editor for %j", async (features, live) => {
    const editor = document.createElement("hui-dialog-edit-card");
    const card = document.createElement("ring-view");
    const options = {
      recording_entity: "camera.recording", live_entity: "camera.live",
      dashboard_controls: true, ...features,
    };
    card.hass = hass;
    card.preview = true;
    card.setConfig(options);
    editor.append(card);
    document.body.append(editor);
    await flush();
    const root = card.shadowRoot!.querySelector("ring-view-preview-controls")!.shadowRoot!;
    expect(root.querySelector(".live")?.getAttribute("aria-selected")).toBe(String(live));
    card.setConfig({ ...options, opening_view: "live" });
    await flush();
    expect(root.querySelector(".live")?.getAttribute("aria-selected")).toBe("true");
    card.setConfig({ ...options, opening_view: "last_recording" });
    await flush();
    expect(root.querySelector(".recording")?.getAttribute("aria-selected")).toBe("true");
    expect(TestCameraStream.active).toBe(0);
  });

  it("refreshes editor stills, falls back on errors and recovers without playback", async () => {
    vi.useFakeTimers();
    const editor = document.createElement("hui-dialog-edit-card");
    const card = document.createElement("ring-view");
    const callWS = vi.fn(async (msg: Record<string, unknown>) =>
      ({ path: String(msg.path) + "?authSig=" + Date.now() }) as never);
    const callService = vi.fn();
    const id = "camera.front_porch";
    const source = camera(id, 0);
    const setState = (state: string) => {
      card.hass = { ...hass, states: { [id]: { ...source, state } }, callWS, callService };
    };
    setState("unavailable");
    card.preview = true;
    card.setConfig({ entity: id });
    editor.append(card);
    document.body.append(editor);
    const tick = async (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    const picture = () => card.shadowRoot!.querySelector("img")!;
    await tick();
    expect(picture().getAttribute("src")).toBe(samplePoster);
    expect(callWS).not.toHaveBeenCalled();
    setState("idle");
    await tick();
    expect(picture().getAttribute("src")).toContain("/api/camera_proxy/" + id);
    picture().dispatchEvent(new Event("error"));
    await tick();
    expect(picture().getAttribute("src")).toBe(samplePoster);
    await tick(10_000);
    expect(picture().getAttribute("src")).toContain("/api/camera_proxy/" + id);
    setState("unknown");
    await tick();
    expect(picture().getAttribute("src")).toBe(samplePoster);
    const count = callWS.mock.calls.length;
    await tick(10_000);
    expect(callWS).toHaveBeenCalledTimes(count);
    setState("idle");
    await tick();
    expect(picture().getAttribute("src")).toContain("/api/camera_proxy/" + id);
    editor.remove();
    const before = callWS.mock.calls.length;
    await tick(20_000);
    expect(callWS).toHaveBeenCalledTimes(before);
    expect(callService).not.toHaveBeenCalled();
    expect(TestCameraStream.active).toBe(0);
  });

  it("discards late signed stills after camera changes even with autoplay enabled", async () => {
    const editor = document.createElement("hui-dialog-edit-card");
    const card = document.createElement("ring-view");
    let resolveOld!: (result: { path: string }) => void;
    const pending = new Promise<{ path: string }>(resolve => { resolveOld = resolve; });
    const callWS = vi.fn(async (msg: Record<string, unknown>) => (
      msg.path === "/api/camera_proxy/camera.live" ? pending : { path: String(msg.path) + "?authSig=next" }
    ) as never);
    card.hass = { ...hass, states: { ...hass.states, "camera.other": camera("camera.other", 2) }, callWS };
    card.preview = true;
    card.setConfig({ entity: "camera.live", dashboard_autoplay: true });
    editor.append(card);
    document.body.append(editor);
    await flush();
    expect(callWS).toHaveBeenCalledWith({ type: "auth/sign_path", path: "/api/camera_proxy/camera.live" });
    card.setConfig({ entity: "camera.other", dashboard_autoplay: true });
    await flush();
    const image = card.shadowRoot!.querySelector("img")!;
    expect(image.getAttribute("src")).toContain("camera.other?authSig=next");
    resolveOld({ path: "/api/camera_proxy/camera.live?authSig=old" });
    await flush();
    expect(image.getAttribute("src")).toContain("camera.other?authSig=next");
    expect(card.shadowRoot!.querySelector("ring-view-dialog, video, ha-camera-stream")).toBeNull();
    expect(TestCameraStream.active).toBe(0);
  });

  it("uses the synthetic scene in the card picker without requesting a camera", async () => {
    const callWS = vi.fn(async (_message: Record<string, unknown>) => ({
      path: "/api/camera_proxy/camera.recording?authSig=temporary",
    }));
    const picker = document.createElement("hui-card-picker");
    const card = document.createElement("ring-view");
    card.setConfig({ recording_entity: "camera.recording", live_entity: "camera.live" });
    card.hass = {
      ...hass,
      callWS: <T>(message: Record<string, unknown>) =>
        callWS(message) as unknown as Promise<T>,
    };
    card.preview = true;
    picker.append(card);
    document.body.append(picker);
    await card.updateComplete;
    await Promise.resolve();

    const image = card.shadowRoot?.querySelector<HTMLImageElement>("img");
    expect(image?.getAttribute("src")).toBe(samplePoster);
    expect(image?.src).not.toContain("image.jpg");
    expect(card.shadowRoot?.querySelector("ring-view-preview-controls")).toBeNull();
    expect(card.shadowRoot?.querySelector(".mode-indicator")).toBeNull();
    expect(callWS).not.toHaveBeenCalled();
  });

  it("uses one name setting for a top-left card label and the viewer title", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      name: "Entrance",
      show_name: true,
    });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;

    expect(card.shadowRoot?.querySelector(".name")?.textContent).toBe("Entrance");
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    expect(dialog?.shadowRoot?.querySelector("h2")?.textContent).toBe("Entrance");
  });

  it("shows a fresh doorbell event without starting a stream and opens Live on tap", async () => {
    const doorbell: HassEntity = {
      entity_id: "event.front_door_ding",
      state: "2026-09-06T12:00:00Z",
      attributes: { event_type: "ring", event_types: ["ring"] },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      doorbell_entity: doorbell.entity_id,
    });
    card.hass = { ...hass, states: { ...hass.states, [doorbell.entity_id]: doorbell } };
    document.body.append(card);
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector(".ring-alert")).toBeNull();
    expect(TestCameraStream.active).toBe(0);

    card.hass = {
      ...hass,
      states: {
        ...hass.states,
        [doorbell.entity_id]: { ...doorbell, state: new Date().toISOString() },
      },
    };
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector(".ring-alert")?.textContent).toContain(
      "Someone is at the door",
    );
    expect(TestCameraStream.active).toBe(0);

    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    expect(
      dialog?.shadowRoot?.querySelector("#ring-view-tab-live")?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(TestCameraStream.active).toBe(1);
  });

  it("shows Ring-MQTT Dings for off-to-on and a new marker while still on", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-09-12T14:19:13Z"));
    const doorbell: HassEntity = {
      entity_id: "binary_sensor.front_door_ding",
      state: "on",
      attributes: { device_class: "occupancy" },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      doorbell_entity: doorbell.entity_id,
    });
    card.hass = { ...hass, states: { ...hass.states, [doorbell.entity_id]: doorbell } };
    document.body.append(card);
    await vi.advanceTimersByTimeAsync(0);
    expect(card.shadowRoot?.querySelector(".ring-alert")).toBeNull();

    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        [doorbell.entity_id]: {
          ...doorbell,
          state: "off",
          attributes: { ...doorbell.attributes, lastDingTime: "2026-09-12T14:18:00Z" },
        },
      },
    };
    await vi.advanceTimersByTimeAsync(0);
    expect(card.shadowRoot?.querySelector(".ring-alert")).toBeNull();

    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        [doorbell.entity_id]: {
          ...doorbell,
          state: "on",
          attributes: { ...doorbell.attributes, lastDingTime: "2026-09-12T14:19:13Z" },
        },
      },
    };
    await vi.advanceTimersByTimeAsync(0);
    expect(card.shadowRoot?.querySelector(".ring-alert")?.textContent).toContain(
      "Someone is at the door",
    );

    await vi.advanceTimersByTimeAsync(2_000);
    card.hass = {
      ...card.hass,
      states: {
        ...card.hass.states,
        [doorbell.entity_id]: {
          ...doorbell,
          state: "on",
          attributes: { ...doorbell.attributes, lastDingTime: "2026-09-12T14:19:15Z" },
        },
      },
    };
    await vi.advanceTimersByTimeAsync(0);

    // The second marker starts a fresh twelve-second alert even though the
    // binary sensor never returned to off.
    await vi.advanceTimersByTimeAsync(10_001);
    expect(card.shadowRoot?.querySelector(".ring-alert")).not.toBeNull();
  });

  it.each([
    ["fresh", "2026-09-12T14:20:05Z", true],
    ["stale", "2026-09-12T14:19:59Z", false],
  ])("handles a %s retained Ring-MQTT Ding on initial load", async (_, lastDingTime, visible) => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-09-12T14:20:12Z"));
    const doorbell: HassEntity = {
      entity_id: "binary_sensor.front_door_ding",
      state: "on",
      attributes: { device_class: "occupancy", lastDingTime },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      doorbell_entity: doorbell.entity_id,
    });
    card.hass = { ...hass, states: { ...hass.states, [doorbell.entity_id]: doorbell } };
    document.body.append(card);
    await vi.advanceTimersByTimeAsync(0);

    expect(card.shadowRoot?.querySelector(".ring-alert") !== null).toBe(visible);
  });

  it("updates Ring-MQTT activity when a same-device motion sibling changes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-09-12T10:30:30Z"));
    const ding: HassEntity = {
      entity_id: "binary_sensor.renamed_ding",
      state: "off",
      attributes: { lastDingTime: "2026-09-12T10:15:30Z" },
    };
    const motion: HassEntity = {
      entity_id: "binary_sensor.renamed_motion",
      state: "off",
      attributes: { lastMotionTime: "2026-09-12T10:17:30Z" },
    };
    const mqttHass: HomeAssistant = {
      ...hass,
      states: {
        ...hass.states,
        [ding.entity_id]: ding,
        [motion.entity_id]: motion,
      },
      entities: {
        ...hass.entities,
        [ding.entity_id]: {
          entity_id: ding.entity_id,
          platform: "mqtt",
          device_id: "front-door",
        },
        [motion.entity_id]: {
          entity_id: motion.entity_id,
          platform: "mqtt",
          device_id: "front-door",
        },
      },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      last_activity_entity: ding.entity_id,
    });
    card.hass = mqttHass;
    document.body.append(card);
    await card.updateComplete;
    let activity = card.shadowRoot?.querySelector("ring-view-activity-time");
    await activity?.updateComplete;
    expect(activity?.shadowRoot?.textContent).toContain("13 min. ago");

    card.hass = {
      ...mqttHass,
      states: {
        ...mqttHass.states,
        [motion.entity_id]: {
          ...motion,
          attributes: { lastMotionTime: "2026-09-12T10:25:30Z" },
        },
      },
    };
    await card.updateComplete;
    activity = card.shadowRoot?.querySelector("ring-view-activity-time");
    await activity?.updateComplete;
    expect(activity?.shadowRoot?.textContent).toContain("5 min. ago");
  });

  it("uses the recording friendly name to label the viewer when the card name is hidden", async () => {
    const card = await mount();
    expect(card.shadowRoot?.querySelector(".name")).toBeNull();
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    const section = dialog?.shadowRoot?.querySelector<HTMLElement>(".dialog");
    expect(dialog?.shadowRoot?.querySelector(".viewer-heading h2")?.textContent).toBe("camera.recording");
    expect(section?.getAttribute("aria-labelledby")).toBe("ring-view-dialog-title");
    expect(section?.hasAttribute("aria-label")).toBe(false);
  });

  it("starts from the unobstructed image when recording autoplay is disabled", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      autoplay_recording: false,
    });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();

    const dialog = getDialog();
    const play = dialog?.shadowRoot?.querySelector<HTMLElement>(".initial-start-surface");
    expect(play?.getAttribute("aria-label")).toBe("Play last recording");
    expect(dialog?.shadowRoot?.querySelector(".play-recording")).toBeNull();
    expect(TestCameraStream.active).toBe(0);
    play?.click();
    await flush();
    expect(TestCameraStream.active).toBe(1);
  });

  it.each([
    ["last_used", "live", "live"],
    ["last_used", "invalid", "last_recording"],
    ["last_recording", "live", "last_recording"],
    ["live", "last_recording", "live"],
  ] as const)("autoplays %s with stored %s, then expands the current tab", async (view, saved, mode) => {
    const key = "ring-view:mode:camera.recording|camera.live";
    window.localStorage.setItem(key, saved);
    const card = document.createElement("ring-view");
    card.hass = hass;
    card.setConfig({
      recording_entity: "camera.recording", live_entity: "camera.live",
      dashboard_controls: true, dashboard_autoplay: true, opening_view: view,
      fullscreen_autoplay_recording: false,
    });
    document.body.append(card);
    await flush();
    const root = card.shadowRoot!.querySelector("ring-view-dialog")!.shadowRoot!;
    expect(root.querySelector(mode === "live" ? ".live" : ".recording")?.getAttribute("aria-selected")).toBe("true");
    expect(window.localStorage.getItem(key)).toBe(saved);
    expect(TestCameraStream.active).toBe(1);
    root.querySelector<HTMLElement>(".expand")!.click();
    await flush();
    expect(getDialog()?.shadowRoot?.querySelector(mode === "live" ? ".live" : ".recording")
      ?.getAttribute("aria-selected")).toBe("true");
    expect(TestCameraStream.active).toBe(mode === "live" ? 1 : 0);
  });

  it.each([{ opening_view: "last_used" }, { remember_last_mode: true }] as const)("remembers explicit tab changes for %j", async options => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      ...options,
    });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector(".mode-indicator")).toBeNull();

    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    let dialog = getDialog();
    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();
    dialog?.close();
    await flush();

    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    dialog = getDialog();
    expect(
      dialog?.shadowRoot
        ?.querySelector("#ring-view-tab-live")
        ?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("refreshes a native-sized still only while the preview is visible", async () => {
    vi.useFakeTimers();
    let intersectionCallback: IntersectionObserverCallback | undefined;
    class TestIntersectionObserver {
      public constructor(callback: IntersectionObserverCallback) {
        intersectionCallback = callback;
      }
      public observe(): void {}
      public unobserve(): void {}
      public disconnect(): void {}
      public takeRecords(): IntersectionObserverEntry[] {
        return [];
      }
      public readonly root = null;
      public readonly rootMargin = "0px";
      public readonly thresholds = [0];
    }
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);

    const callWS = vi.fn(async (_message: Record<string, unknown>) => ({
      path: "/api/camera_proxy/camera.recording?authSig=temporary",
    }));
    const card = document.createElement("ring-view");
    card.setConfig({ recording_entity: "camera.recording", live_entity: "camera.live" });
    card.hass = {
      ...hass,
      callWS: <T>(message: Record<string, unknown>) =>
        callWS(message) as unknown as Promise<T>,
    };
    document.body.append(card);
    await card.updateComplete;
    await Promise.resolve();
    expect(callWS).not.toHaveBeenCalled();

    intersectionCallback?.(
      [{ isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
    expect(callWS).toHaveBeenCalledTimes(1);
    expect(callWS).toHaveBeenCalledWith({
      type: "auth/sign_path",
      path: "/api/camera_proxy/camera.recording",
    });
    const image = card.shadowRoot?.querySelector<HTMLImageElement>("img");
    expect(image?.getAttribute("src")).toContain("width=640");
    expect(image?.getAttribute("src")).not.toContain("height=");
    expect(card.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();

    await vi.advanceTimersByTimeAsync(10_000);
    await Promise.resolve();
    expect(callWS).toHaveBeenCalledTimes(2);

    intersectionCallback?.(
      [{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );
    await vi.advanceTimersByTimeAsync(20_000);
    expect(callWS).toHaveBeenCalledTimes(2);
  });

  it("keeps exactly one renderer while switching and removes it on close", async () => {
    const card = await mount();
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    expect(TestCameraStream.active).toBe(1);

    const dialog = getDialog();
    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();
    expect(TestCameraStream.active).toBe(1);

    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-recording")?.click();
    await flush();
    expect(TestCameraStream.active).toBe(1);

    dialog?.close();
    await flush();
    expect(TestCameraStream.active).toBe(0);
  });

  it("keeps the global viewer and renderer when the card disconnects", async () => {
    const card = await mount();
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    expect(TestCameraStream.active).toBe(1);
    const dialog = getDialog();
    expect(card.shadowRoot?.querySelector("ring-view-dialog")).toBeNull();
    expect(dialog?.parentElement).toBe(document.body);
    card.remove();
    await flush();
    expect(dialog?.open).toBe(true);
    expect(dialog?.shadowRoot?.querySelector('[role="dialog"]')).not.toBeNull();
    expect(TestCameraStream.active).toBe(1);
    dialog?.close();
    await flush();
    expect(TestCameraStream.active).toBe(0);
  });

  it.each(["scoped", "lost", "notification", "late"])("restores safe access for shared cameras (%s)", async scenario => {
    const callService = vi.fn(async () => undefined);
    const add = async (door: string) => {
      const card = document.createElement("ring-view");
      card.setConfig({ live_entity: "camera.live", recording_entity: "camera.recording",
        door_entity: door, opening_view: "live" });
      card.hass = { ...hass, callService, states: { ...hass.states,
        [door]: { entity_id: door, state: "locked", attributes: {} },
      } };
      document.body.append(card);
      await card.updateComplete;
      return card;
    };
    history.replaceState(null, "", "/");
    await add("lock.gate");
    const second = await add("lock.door");
    second.shadowRoot!.querySelector<HTMLElement>(".preview")!.click();
    await flush();
    expect(getDialog()?.config?.door_entity).toBe("lock.door");
    const url = new URL(history.state.refreshUrl, location.origin);
    expect(url.search).not.toContain("lock.");
    expect(url.searchParams.has("ring-view-card")).toBe(true);
    document.body.replaceChildren();
    if (scenario === "lost") sessionStorage.removeItem("ring-view:viewer");
    if (scenario === "notification" || scenario === "late") url.searchParams.delete("ring-view-card");
    history.replaceState(null, "", url);
    vi.useFakeTimers();
    await add("lock.gate");
    const button = () => getDialog()?.shadowRoot!.querySelector<HTMLButtonElement>(".door-action");
    const hold = () => button()!.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    if (scenario === "late") {
      await vi.advanceTimersByTimeAsync(0);
      expect(button()?.disabled).toBe(false);
      hold();
      await vi.advanceTimersByTimeAsync(800);
    }
    await add("lock.door");
    await vi.advanceTimersByTimeAsync(0);
    expect(getDialog()?.open).toBe(true);
    if (scenario === "scoped") {
      expect(getDialog()?.config?.door_entity).toBe("lock.door");
      hold();
      await vi.advanceTimersByTimeAsync(1600);
      expect(callService).toHaveBeenCalledExactlyOnceWith("lock", "unlock", { entity_id: "lock.door" });
    } else {
      expect(button()).toBeNull();
      await vi.advanceTimersByTimeAsync(1600);
      expect(callService).not.toHaveBeenCalled();
    }
    getDialog()?.close();
    history.replaceState(null, "", "/");
  });

  it.each(["close", "back", "back before event", "native", "other dialog", "navigate", "dismiss", "other card"])(
    "handles Stream connection closing over Live (%s)", async scenario => {
      history.replaceState(null, "", "/dashboard?section=front");
      const card = await mount();
      card.shadowRoot!.querySelector<HTMLElement>(".preview")!.click();
      await flush();
      const dialog = getDialog()!;
      dialog.shadowRoot!.querySelector<HTMLElement>("#ring-view-tab-live")!.click();
      await flush();
      const url = history.state.refreshUrl;
      const parent = { dialog: "ring-view-dialog", marker: 1 };
      const next = new URL(url, location.origin);
      if (scenario === "other card") next.searchParams.set("ring-view-card", "another");
      // HA can push the parent tag before or after the child finishes closing.
      history.replaceState(scenario === "back" ? { opensDialog: true }
        : scenario === "native" ? { ...parent, refreshUrl: url } : parent, "",
        scenario.startsWith("back") ? "/dashboard?section=front" : next);
      const replace = vi.spyOn(history, "replaceState");
      document.dispatchEvent(new CustomEvent("dialog-closed", {
        bubbles: true, composed: true,
        detail: { dialog: scenario === "other dialog" ? "dialog-other" : "dialog-camera-stream-info" },
      }));
      if (scenario === "back") history.pushState(parent, "");
      if (scenario === "navigate") history.pushState(parent, "", "/elsewhere");
      if (scenario === "dismiss") dialog.close();
      await flush();
      if (scenario === "close" || scenario.startsWith("back")) {
        expect(history.state).toEqual({ ...parent, refreshUrl: url });
        expect(location.pathname + location.search).toBe(url);
        expect(TestCameraStream.active).toBe(1);
      } else if (scenario === "dismiss") {
        expect(dialog.open).toBe(false);
        expect(history.state?.refreshUrl).toBeUndefined();
      } else {
        expect(replace).not.toHaveBeenCalled();
      }
      replace.mockRestore();
      dialog.close();
      await flush();
      history.replaceState(null, "", "/");
    },
  );

  it("restores the matching viewer after Home Assistant rebuilds the frontend", async () => {
    const card = await mount();
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    getDialog()?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();

    expect(location.search).toContain("ring-view-live-entity=camera.live");
    expect(location.search).toContain("ring-view-mode=live");
    expect(history.state.refreshUrl).toContain("ring-view-mode=live");

    document.body.replaceChildren();
    history.replaceState(null, "", history.state.refreshUrl);
    vi.useFakeTimers();
    const restoredCard = await mount();
    await vi.advanceTimersByTimeAsync(0);
    await restoredCard.updateComplete;

    const restoredDialog = getDialog();
    expect(restoredCard.shadowRoot?.querySelector("ring-view-dialog")).toBeNull();
    expect(restoredDialog?.open).toBe(true);
    expect(
      restoredDialog?.shadowRoot
        ?.querySelector("#ring-view-tab-live")
        ?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(TestCameraStream.active).toBe(1);
    const restoredPlayer = restoredDialog?.shadowRoot?.querySelector("ring-view-native-camera-adapter");
    expect(restoredPlayer?.muted).toBe(true);
    // Successful automatic recovery keeps the same renderer with no retries.
    await vi.advanceTimersByTimeAsync(120_000);
    await restoredDialog?.updateComplete;
    expect(TestCameraStream.active).toBe(1);
    expect(restoredDialog?.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBe(restoredPlayer);

    vi.useRealTimers();
    restoredDialog?.close();
    await flush();
    expect(location.search).not.toContain("ring-view-");
    expect(TestCameraStream.active).toBe(0);
  });

  it("replaces a failed talkback session with one reconnecting surface", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      two_way_audio: true,
    });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();

    expect(dialog?.shadowRoot?.textContent).toContain("Reconnecting live view…");
    expect(dialog?.shadowRoot?.textContent).not.toContain(
      "Connecting video and incoming audio.",
    );
    expect(dialog?.shadowRoot?.querySelector("ring-view-ring-webrtc-player")).toBeNull();
    expect(
      dialog?.shadowRoot?.querySelector('button[aria-label="Hold to talk"]'),
    ).toBeNull();
  });

  describe("single-camera notification links", () => {
    const link = "/entrance?tab=1&ring-view-camera=camera.live&ring-view-mode=live#door";

    afterEach(async () => {
      getDialog()?.closeDialog();
      await flush();
      history.replaceState(null, "", "/");
    });

    it("opens from an existing dashboard without waiting for another hass update", async () => {
      await mount();
      await flush();
      history.pushState(null, "", link);
      window.dispatchEvent(new CustomEvent("location-changed"));
      await vi.waitFor(() => expect(getDialog()?.open).toBe(true));
      expect(window.location.search).not.toContain("ring-view-camera=");
      expect(window.location.search).toContain("ring-view-mode=live");
      expect(window.location.search).toContain("tab=1");
      expect(window.location.hash).toBe("#door");
    });

    it("uses the saved primary even when the playback pair differs", async () => {
      history.replaceState(null, "", link.replace("camera.live", "camera.primary"));
      const card = document.createElement("ring-view");
      card.setConfig({entity: "camera.primary", live_entity: "camera.live", recording_entity: "camera.recording"});
      card.hass = hass;
      document.body.append(card);
      await vi.waitFor(() => expect(getDialog()?.open).toBe(true));
      expect(location.search).toContain("ring-view-live-entity=camera.live");
      expect(location.search).toContain("ring-view-recording-entity=camera.recording");
    });

    it("keeps conflicting cards on the dashboard and consumes the request", async () => {
      history.replaceState(null, "", link);
      await mount();
      const other = await mount();
      other.setConfig({live_entity: "camera.live", recording_entity: "camera.other", door_entity: "lock.other"});
      await vi.waitFor(() => expect(location.search).toBe("?tab=1"));
      expect(getDialog()?.open).not.toBe(true);
      expect(TestCameraStream.active).toBe(0);
    });

    it("closes a notification viewer if another match mounts late", async () => {
      history.replaceState(null, "", link);
      await mount();
      await vi.waitFor(() => expect(getDialog()?.open).toBe(true));
      await mount();
      await flush();
      expect(getDialog()?.open).not.toBe(true);
    });

    it("never substitutes a stream for an unavailable recording", async () => {
      history.replaceState(null, "", link.replace("mode=live", "mode=last_recording"));
      const card = document.createElement("ring-view");
      card.setConfig({entity:"camera.live", recording_entity:false});
      card.hass = hass;
      document.body.append(card);
      await card.updateComplete;
      await new Promise(resolve => setTimeout(resolve, 180));
      expect(getDialog()?.open).not.toBe(true);
      expect(TestCameraStream.active).toBe(0);
    });

    it("opens an older paired card by its recording camera after popstate", async () => {
      await mount();
      history.pushState(null, "", link.replace("camera.live", "camera.recording").replace("mode=live", "mode=last_recording"));
      window.dispatchEvent(new PopStateEvent("popstate"));
      await vi.waitFor(() => expect(getDialog()?.open).toBe(true));
      expect(window.location.search).toContain("ring-view-mode=last_recording");
    });
  });

  it("does not restore a viewer into a card for another camera pair", async () => {
    history.replaceState(
      null,
      "",
      "/?ring-view-live-entity=camera.entrance_live"
        + "&ring-view-recording-entity=camera.entrance_recording"
        + "&ring-view-mode=live",
    );
    const card = await mount();
    await flush();

    expect(card.shadowRoot?.querySelector("ring-view-dialog")).toBeNull();
    expect(getDialog()?.open).not.toBe(true);
    expect(TestCameraStream.active).toBe(0);
  });

  it("waits for the unavailable camera when restoring a Live viewer", async () => {
    history.replaceState(
      null,
      "",
      "/?ring-view-live-entity=camera.live"
        + "&ring-view-recording-entity=camera.recording"
        + "&ring-view-mode=live",
    );
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    card.hass = {
      ...hass,
      states: {
        ...hass.states,
        "camera.live": { ...hass.states["camera.live"]!, state: "unavailable" },
      },
    };
    document.body.append(card);
    await card.updateComplete;
    await flush();

    const dialog = getDialog();
    expect(dialog?.open).toBe(true);
    expect(dialog?.shadowRoot?.querySelector('[data-status="reconnecting"]')).not.toBeNull();
    expect(dialog?.shadowRoot?.querySelector(".unavailable-state")).toBeNull();
    expect(dialog?.shadowRoot?.querySelector("ring-view-native-camera-adapter")).toBeNull();
    expect(TestCameraStream.active).toBe(0);
  });

  it("keeps a still-active doorbell notice when restoring the viewer", async () => {
    const ringingUntil = Date.now() + 10_000;
    history.replaceState(
      null,
      "",
      "/?ring-view-live-entity=camera.live"
        + "&ring-view-recording-entity=camera.recording"
        + "&ring-view-mode=last_recording"
        + `&ring-view-ringing-until=${ringingUntil}`,
    );
    await mount();
    await flush();

    const alert = getDialog()?.shadowRoot?.querySelector(".doorbell-alert-layer");
    expect(alert?.textContent).toContain("Open live view");
    expect(alert?.textContent).not.toContain("Someone is at the door");
    expect(
      getDialog()?.shadowRoot?.querySelector(".ring-indicator")?.getAttribute("aria-label"),
    ).toBe("Someone is at the door");
    expect(getDialog()?.shadowRoot?.querySelector(".dialog-ring-alert")).toBeNull();
  });

  it.each([2_000, 20_000])("preserves the original doorbell alert expiry after %i ms detached", async (detachedFor) => {
    vi.useFakeTimers();
    const doorbell: HassEntity = {
      entity_id: "event.doorbell", state: "2026-09-07T12:00:00Z", attributes: { event_type: "ring" },
    };
    const card = document.createElement("ring-view");
    card.setConfig({ recording_entity: "camera.recording", live_entity: "camera.live", doorbell_entity: doorbell.entity_id });
    card.hass = { ...hass, states: { ...hass.states, [doorbell.entity_id]: doorbell } };
    document.body.append(card);
    await vi.advanceTimersByTimeAsync(0);
    card.hass = {
      ...card.hass, states: { ...card.hass.states, [doorbell.entity_id]: { ...doorbell, state: new Date().toISOString() } },
    };
    await vi.advanceTimersByTimeAsync(0);
    expect(card.shadowRoot!.querySelector(".ring-alert")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1_000);
    card.remove();
    await vi.advanceTimersByTimeAsync(detachedFor);
    document.body.append(card);
    await vi.advanceTimersByTimeAsync(0);
    if (detachedFor < 11_000) {
      expect(card.shadowRoot!.querySelector(".ring-alert")).not.toBeNull();
      await vi.advanceTimersByTimeAsync(11_000 - detachedFor);
    }
    expect(card.shadowRoot!.querySelector(".ring-alert")).toBeNull();
    // An expired ring must not force Live when the configured default is Recording.
    card.shadowRoot!.querySelector<HTMLElement>(".preview")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(getDialog()?.shadowRoot?.querySelector("#ring-view-tab-recording")?.getAttribute("aria-selected")).toBe("true");
  });

  it("reuses the managed dialog safely when another card opens it", async () => {
    const first = await mount();
    first.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    expect(TestCameraStream.active).toBe(1);

    const secondRecording = camera("camera.garden_recording", 0);
    const secondLive = camera("camera.garden_live", 2);
    const second = document.createElement("ring-view");
    second.setConfig({
      recording_entity: secondRecording.entity_id,
      live_entity: secondLive.entity_id,
      name: "Garden",
      show_name: true,
      default_mode: "live",
    });
    second.hass = {
      ...hass,
      entities: {
        ...hass.entities,
        [secondRecording.entity_id]: {
          entity_id: secondRecording.entity_id,
          platform: "ring",
        },
        [secondLive.entity_id]: {
          entity_id: secondLive.entity_id,
          platform: "ring",
        },
      },
      states: {
        ...hass.states,
        [secondRecording.entity_id]: secondRecording,
        [secondLive.entity_id]: secondLive,
      },
    };
    document.body.append(second);
    await second.updateComplete;
    second.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();

    expect(getDialog()).toBe(dialog);
    expect(dialog?.shadowRoot?.querySelector("h2")?.textContent).toBe("Garden");
    expect(
      dialog?.shadowRoot?.querySelector("#ring-view-tab-live")?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(TestCameraStream.active).toBe(1);
    dialog?.close();
    await flush();
    expect(TestCameraStream.active).toBe(0);
  });

  it("shows a temporary Ding indicator while Live is running", async () => {
    const doorbell: HassEntity = {
      entity_id: "event.front_door_ding",
      state: "2026-09-07T08:00:00Z",
      attributes: { event_type: "ring" },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      doorbell_entity: doorbell.entity_id,
      default_mode: "live",
    });
    card.hass = {
      ...hass,
      states: { ...hass.states, [doorbell.entity_id]: doorbell },
    };
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();

    const dialog = getDialog();
    expect(TestCameraStream.active).toBe(1);
    dialog!.hass = {
      ...hass,
      states: {
        ...hass.states,
        [doorbell.entity_id]: {
          ...doorbell,
          state: new Date().toISOString(),
        },
      },
    };
    await dialog!.updateComplete;
    await flush();

    expect(dialog?.shadowRoot?.querySelector(".doorbell-alert-layer")).toBeNull();
    const indicator = dialog?.shadowRoot?.querySelector(".ring-indicator");
    expect(indicator?.getAttribute("aria-label")).toBe("Someone is at the door");
    expect(TestCameraStream.active).toBe(1);
    dialog?.close();
  });

  it("shows a repeated Ring-MQTT Ding in Live while the sensor remains on", async () => {
    const doorbell: HassEntity = {
      entity_id: "binary_sensor.front_door_ding",
      state: "on",
      attributes: {
        device_class: "occupancy",
        lastDingTime: "2026-09-12T14:19:13Z",
      },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      doorbell_entity: doorbell.entity_id,
      default_mode: "live",
    });
    card.hass = {
      ...hass,
      states: { ...hass.states, [doorbell.entity_id]: doorbell },
    };
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();

    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-09-12T14:20:10Z"));
    const dialog = getDialog();
    expect(dialog?.shadowRoot?.querySelector(".ring-indicator")).toBeNull();
    dialog!.hass = {
      ...hass,
      states: {
        ...hass.states,
        [doorbell.entity_id]: {
          ...doorbell,
          attributes: {
            ...doorbell.attributes,
            lastDingTime: "2026-09-12T14:20:10Z",
          },
        },
      },
    };
    await dialog!.updateComplete;
    await vi.advanceTimersByTimeAsync(0);

    expect(
      dialog?.shadowRoot?.querySelector(".ring-indicator")?.getAttribute("aria-label"),
    ).toBe("Someone is at the door");
    expect(dialog?.shadowRoot?.querySelector(".doorbell-alert-layer")).toBeNull();
    expect(TestCameraStream.active).toBe(1);
    const bell = () => dialog!.shadowRoot!.querySelector(".viewer-header .ring-indicator");
    expect(bell()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(9_000);
    dialog!.hass = {
      ...hass, states: { ...hass.states, [doorbell.entity_id]: {
        ...doorbell, attributes: { ...doorbell.attributes, lastDingTime: "2026-09-12T14:20:19Z" },
      } },
    };
    await dialog!.updateComplete;
    await vi.advanceTimersByTimeAsync(11_999);
    expect(bell()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(bell()).toBeNull();
    expect(TestCameraStream.active).toBe(1);
    vi.useRealTimers();
    dialog?.close();
  });

  it("keeps a global camera error primary when a Ding arrives in Live", async () => {
    const doorbell: HassEntity = {
      entity_id: "event.front_door_ding",
      state: "2026-09-07T08:00:00Z",
      attributes: { event_type: "ring" },
    };
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      doorbell_entity: doorbell.entity_id,
      default_mode: "live",
    });
    card.hass = {
      ...hass,
      states: { ...hass.states, [doorbell.entity_id]: doorbell },
    };
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();

    const dialog = getDialog();
    expect(TestCameraStream.active).toBe(1);
    card.remove();
    dialog!.hass = {
      ...hass,
      states: {
        ...hass.states,
        "camera.live": { ...hass.states["camera.live"]!, state: "unavailable" },
        [doorbell.entity_id]: {
          ...doorbell,
          state: new Date().toISOString(),
        },
      },
    };
    await dialog!.updateComplete;
    await flush();

    expect(dialog?.open).toBe(true);
    expect(dialog?.shadowRoot?.querySelector(".playback-error [role=status]")?.textContent).toBe("Unavailable");
    expect(dialog?.shadowRoot?.querySelector(".doorbell-alert-layer")).toBeNull();
    expect(
      dialog?.shadowRoot?.querySelector(".ring-indicator")?.getAttribute("aria-label"),
    ).toBe("Someone is at the door");
    expect(TestCameraStream.active).toBe(0);
    dialog?.close();
  });

  it("preserves fullscreen recording audio and offers native Play if autoplay is blocked", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    card.hass = {
      ...hass,
      states: {
        ...hass.states,
        "camera.recording": {
          ...hass.states["camera.recording"]!,
          attributes: {
            ...hass.states["camera.recording"]!.attributes,
            video_url: "https://example.test/latest-recording.mp4",
          },
        },
      },
    };
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();

    const dialog = getDialog();
    const video = dialog?.shadowRoot?.querySelector<HTMLVideoElement>("video");
    expect(video?.src).toBe("https://example.test/latest-recording.mp4");
    expect(video?.muted).toBe(false);
    expect(TestCameraStream.active).toBe(0);
    const play = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new DOMException("Autoplay blocked", "NotAllowedError"));
    Object.defineProperty(video, "play", { configurable: true, value: play });
    video?.dispatchEvent(new Event("canplay"));
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    expect(video?.muted).toBe(false);
    expect(dialog?.shadowRoot?.textContent).toContain(
      "The browser blocked automatic playback with sound. Press Play to start the recording.",
    );
    expect(video?.controls).toBe(true);
    expect(dialog?.shadowRoot?.querySelector(".audio-button")).toBeNull();
    expect(play).toHaveBeenCalledTimes(1);

    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();
    expect(dialog?.shadowRoot?.querySelector("video")).toBeNull();
    expect(TestCameraStream.active).toBe(1);
  });

  it("announces when Home Assistant reports live audio", async () => {
    const card = await mount();
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();
    const stream = dialog?.shadowRoot
      ?.querySelector("ring-view-native-camera-adapter")
      ?.shadowRoot?.querySelector<TestCameraStream>("ha-camera-stream");
    expect(stream?.muted).toBe(false);
    const player = document.createElement("span");
    stream?.shadowRoot?.append(player);
    player.dispatchEvent(
      new CustomEvent("streams", {
        detail: { hasAudio: true, hasVideo: true },
        bubbles: true,
        composed: true,
      }),
    );
    await flush();
    expect(dialog?.shadowRoot?.textContent).toContain(
      "Live view connected. Audio is available.",
    );

    expect(dialog?.shadowRoot?.querySelector(".audio-button")).toBeNull();
    expect(stream?.muted).toBe(false);
    expect(TestCameraStream.active).toBe(1);
  });

  it("uses native playback without a talk button for an unsupported live platform", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      two_way_audio: true,
    });
    card.hass = {
      ...hass,
      entities: {
        ...hass.entities,
        "camera.live": { entity_id: "camera.live", platform: "generic" },
      },
    };
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();

    expect(
      dialog?.shadowRoot?.querySelector("ring-view-ring-webrtc-player"),
    ).toBeNull();
    expect(
      dialog?.shadowRoot?.querySelector("ring-view-native-camera-adapter"),
    ).not.toBeNull();
    expect(dialog?.shadowRoot?.textContent).not.toContain("Hold to talk");
  });

  it("leaves fullscreen and audio to the native media controls", async () => {
    const card = document.createElement("ring-view");
    card.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      live_muted: true,
    });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    card.shadowRoot?.querySelector<HTMLElement>(".preview")?.click();
    await flush();
    const dialog = getDialog();
    expect(
      dialog?.shadowRoot?.querySelector("#ring-view-tab-recording .mode-icon-recording"),
    ).not.toBeNull();
    expect(
      dialog?.shadowRoot?.querySelector("#ring-view-tab-live .mode-icon-live"),
    ).not.toBeNull();
    dialog?.shadowRoot?.querySelector<HTMLElement>("#ring-view-tab-live")?.click();
    await flush();

    const adapter =
      dialog?.shadowRoot?.querySelector<RingViewNativeCameraAdapter>(
        "ring-view-native-camera-adapter",
      );
    const stream = adapter?.shadowRoot?.querySelector<
      TestCameraStream & { controls?: boolean }
    >(
      "ha-camera-stream",
    );
    expect(stream?.controls).toBe(true);
    expect(stream?.muted).toBe(true);
    expect(adapter?.passiveSurface).toBe(true);
    expect(dialog?.shadowRoot?.querySelector(".audio-button")).toBeNull();
    expect(
      dialog?.shadowRoot?.querySelector('[aria-label="Enter fullscreen"]'),
    ).toBeNull();
    expect(TestCameraStream.active).toBe(1);
  });
});
