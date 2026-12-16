import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { HomeAssistant } from "../../src/types";
import { TestCameraStream } from "../setup";

async function restore({ hidden = false, connected = true } = {}) {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  TestCameraStream.autoLoad = false;
  const events = new EventTarget();
  const connection = {
    connected,
    subscribeMessage: async () => () => undefined,
    addEventListener: vi.fn((event: string, callback: () => void) => events.addEventListener(event, callback)),
    removeEventListener: vi.fn((event: string, callback: () => void) => events.removeEventListener(event, callback)),
  };
  const camera = (entity_id: string) => ({ entity_id, state: "idle", attributes: { supported_features: 2 } });
  const hass: HomeAssistant = {
    states: { "camera.live": camera("camera.live"), "camera.recording": camera("camera.recording") },
    hassUrl: (path = "") => path,
    callWS: async () => ({}) as never,
    connection,
  };
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = hass;
  document.body.append(dialog);
  dialog.showDialog({
    config: normalizeConfig({ live_entity: "camera.live", recording_entity: "camera.recording", live_muted: false, show_name: true }),
    mode: "live", restored: true,
  });
  await vi.advanceTimersByTimeAsync(0);
  const adapter = () => dialog.shadowRoot?.querySelector("ring-view-native-camera-adapter");
  const resume = () => dialog.shadowRoot?.querySelector<HTMLButtonElement>(".resume-live");
  return { dialog, hass, connection, events, visibility, adapter, resume };
}

describe("automatic restored live recovery", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(["toolbar", "bottom", "overlay"] as const)("keeps Live in both toolbars and times out only the overlay (%s)", async layout => {
    const { dialog: expanded, hass, adapter } = await restore();
    const card = document.createElement("ring-view-dialog");
    card.hass = hass;
    document.body.append(card);
    card.showInline({
      mode: "live", start: "live",
      config: normalizeConfig({ live_entity: "camera.live", recording_entity: "camera.recording", show_name: true,
        dashboard_controls: true, dashboard_control_layout: layout }),
    });
    card.setInlineVisible(true);
    await vi.advanceTimersByTimeAsync(0);
    const root = card.shadowRoot!;
    const status = () => root.querySelector(layout !== "overlay" ? ".viewer-heading .toolbar-status" : ".dashboard-status .media-badge")?.textContent;
    const player = root.querySelector("ring-view-native-camera-adapter")!;
    const title = root.querySelector("h2");
    expect(title).not.toBeNull();
    expect(root.querySelector(".header .media-badge")).toBeNull();
    expect(status()).toBe("Connecting…");
    player.dispatchEvent(new CustomEvent("native-media-ready"));
    adapter()!.dispatchEvent(new CustomEvent("native-media-ready"));
    await vi.advanceTimersByTimeAsync(900);
    expect(status()).toBe("Live");
    card.hass = { ...hass };
    player.dispatchEvent(new CustomEvent("native-media-ready"));
    await vi.advanceTimersByTimeAsync(551);
    expect(root.querySelector(".dashboard-status")).toBeNull();
    expect(status()).toBe(layout !== "overlay" ? "Live" : undefined);
    expect(expanded.shadowRoot?.querySelector(".viewer-heading .toolbar-status")?.textContent).toBe("Live");
    expect(expanded.shadowRoot?.querySelector(".media-badge")).toBeNull();
    player.dispatchEvent(new CustomEvent("native-video-restarting", { detail: true }));
    await card.updateComplete;
    expect(status()).toBe("Reconnecting…");
    player.dispatchEvent(new CustomEvent("native-video-restarting", { detail: false }));
    await card.updateComplete;
    expect(status()).toBe("Live");
    card.hass = { ...hass, states: { ...hass.states, "camera.live": {
      ...hass.states["camera.live"]!, state: "unavailable",
    } } };
    await vi.advanceTimersByTimeAsync(2000);
    expect(root.querySelector(".dashboard-status")).toBeNull();
    expect(status()).toBe(layout !== "overlay" ? "Unavailable" : undefined);
    expect(root.querySelector(".unavailable-state .state-title")?.textContent).toBe(layout === "overlay" ? "Unavailable" : undefined);
    expect(root.querySelector(".unavailable-state button")).not.toBeNull();
    expect(root.querySelector("h2")).toBe(title);
  });

  it("makes one muted attempt and preserves successful playback", async () => {
    const { dialog, adapter, resume } = await restore();
    const player = adapter();
    expect(player).not.toBeNull();
    expect(player?.muted).toBe(true);
    player?.dispatchEvent(new CustomEvent("native-media-ready"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBe(player);
    expect(TestCameraStream.active).toBe(1);
    expect(resume()).toBeNull();
    expect(dialog.shadowRoot?.querySelector(".state-layer")).toBeNull();
  });

  it("shows Live only after readiness and removes it when the player becomes unavailable", async () => {
    const { dialog, adapter } = await restore();
    const heading = dialog.shadowRoot?.querySelector("h2");
    expect(heading).not.toBeNull();
    expect(dialog.shadowRoot?.querySelector(".subtitle-slot")).toBeNull();
    expect(dialog.shadowRoot?.querySelector(".toolbar-status")?.textContent).toBe("Connecting…");
    expect(dialog.shadowRoot?.querySelector(".spinner")).toBeNull();
    expect(dialog.shadowRoot?.querySelector("ring-view-activity-time")).toBeNull();
    adapter()?.dispatchEvent(new CustomEvent("native-media-ready"));
    await dialog.updateComplete;
    expect(dialog.shadowRoot?.querySelector(".toolbar-status")?.textContent).toBe("Live");
    expect(dialog.shadowRoot?.querySelector("h2")).toBe(heading);
    adapter()?.dispatchEvent(new CustomEvent("native-media-error", { detail: "component-unavailable" }));
    await dialog.updateComplete;
    expect(dialog.shadowRoot?.querySelector(".toolbar-status")).toBeNull();
    expect(dialog.shadowRoot?.querySelector("h2")).toBe(heading);
  });

  it("tracks only the selected WebRTC video through a same-element restart", async () => {
    const { dialog, adapter } = await restore();
    const player = adapter()!;
    const host = player.shadowRoot!.querySelector("ha-camera-stream")!;
    const video = document.createElement("video");
    const background = document.createElement("video");
    const status = () => dialog.shadowRoot!.querySelector(".toolbar-status")?.textContent;
    let readyState = 4;
    Object.defineProperties(video, {
      videoWidth: { get: () => readyState ? 640 : 0 }, videoHeight: { value: 360 },
      readyState: { get: () => readyState },
    });
    video.srcObject = {} as MediaStream;
    Object.assign(host, { videoElement: video });
    host.shadowRoot!.append(background, video);
    host.dispatchEvent(new CustomEvent("stream-type-changed", { detail: { type: "web_rtc" } }));
    host.dispatchEvent(new CustomEvent("streams", { detail: { hasVideo: true } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(status()).toBe("Live");
    background.dispatchEvent(new Event("emptied"));
    host.dispatchEvent(new CustomEvent("microphone-changed", { detail: { state: "connecting" } }));
    video.dispatchEvent(new Event("emptied")); // Late event after a frame already arrived.
    await dialog.updateComplete;
    expect(status()).toBe("Live");
    readyState = 0;
    video.srcObject = null;
    video.dispatchEvent(new Event("emptied"));
    await dialog.updateComplete;
    expect(status()).toBe("Reconnecting…");
    background.dispatchEvent(new Event("playing"));
    video.dispatchEvent(new Event("loadeddata"));
    await dialog.updateComplete;
    expect(status()).toBe("Reconnecting…");
    video.srcObject = {} as MediaStream;
    readyState = 4;
    video.dispatchEvent(new Event("loadeddata"));
    await dialog.updateComplete;
    expect(status()).toBe("Live");
    expect(adapter()).toBe(player);
    expect(TestCameraStream.active).toBe(1);
  });

  it("falls back to manual Resume after one automatic native playback timeout", async () => {
    const { dialog, adapter, resume, events } = await restore();
    const oldPlayer = adapter();
    expect(oldPlayer).not.toBeNull();
    await vi.advanceTimersByTimeAsync(20_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()).toBeNull();
    expect(resume()).not.toBeNull();
    expect(dialog.shadowRoot?.querySelector('[role="alert"]')).toBeNull();
    // Readiness from the discarded renderer and repeated HA updates cannot
    // revive it or re-arm automatic recovery after the attempt is exhausted.
    oldPlayer?.dispatchEvent(new CustomEvent("native-media-ready"));
    events.dispatchEvent(new Event("ready"));
    dialog.hass = { ...dialog.hass! };
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBeNull();
    expect(TestCameraStream.active).toBe(0);
    const button = resume();
    button?.click();
    button?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(TestCameraStream.active).toBe(1);
    // A failed manual attempt is still an honest error with explicit Retry.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(dialog.shadowRoot?.querySelector('[role="alert"]')).not.toBeNull();
    expect(adapter()).toBeNull();
  });

  it("reports a missing native component without inventing an audio fallback", async () => {
    const { dialog, adapter, resume } = await restore();
    adapter()?.dispatchEvent(new CustomEvent("native-media-error", { detail: "component-unavailable" }));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBeNull();
    expect(resume()).toBeNull();
    expect(dialog.shadowRoot?.querySelector(".state-title")?.textContent).toContain("Native camera playback is unavailable.");
    expect(TestCameraStream.active).toBe(0);
  });

  it.each(["hidden", "offline"])("waits while %s before consuming its one attempt", async (reason) => {
    const { adapter, connection, events, visibility } = await restore({ hidden: reason === "hidden", connected: reason !== "offline" });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBeNull();
    visibility.mockReturnValue(false);
    connection.connected = true;
    document.dispatchEvent(new Event("visibilitychange"));
    events.dispatchEvent(new Event("ready"));
    await vi.advanceTimersByTimeAsync(0);
    const player = adapter();
    expect(player).not.toBeNull();
    player?.dispatchEvent(new CustomEvent("native-media-ready"));
    document.dispatchEvent(new Event("visibilitychange"));
    events.dispatchEvent(new Event("ready"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBe(player);
    expect(TestCameraStream.active).toBe(1);
  });

  it.each(["close", "recording"])("cancels queued recovery on %s", async (action) => {
    const { dialog, adapter, connection, events } = await restore({ connected: false });
    if (action === "close") dialog.close();
    if (action === "recording") dialog.shadowRoot?.querySelector<HTMLButtonElement>("#ring-view-tab-recording")?.click();
    await vi.advanceTimersByTimeAsync(0);
    connection.connected = true;
    events.dispatchEvent(new Event("ready"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()?.stateObj?.entity_id).not.toBe("camera.live");
    expect(connection.removeEventListener).toHaveBeenCalledWith("ready", expect.any(Function));
  });

  it.each(["ready", "timeout", "close", "recording"])("handles a restarting camera on %s", async action => {
    const { dialog, hass, adapter, connection, events } = await restore({ connected: false });
    const offline = { ...hass, states: { ...hass.states, "camera.live": { ...hass.states["camera.live"]!, state: "unavailable" } } };
    dialog.hass = offline;
    await vi.advanceTimersByTimeAsync(0);
    connection.connected = true;
    events.dispatchEvent(new Event("ready"));
    await vi.advanceTimersByTimeAsync(20_000);
    dialog.hass = { ...offline };
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()).toBeNull();
    expect(dialog.shadowRoot!.querySelector('[data-status="reconnecting"]')).not.toBeNull();
    expect(dialog.shadowRoot!.querySelector(".unavailable-state, .visitor-controls, .resume-live")).toBeNull();
    if (action === "timeout") {
      await vi.advanceTimersByTimeAsync(10_001);
      const error = dialog.shadowRoot!.querySelector(".unavailable-state")!;
      expect(dialog.shadowRoot!.querySelector(".toolbar-status")?.textContent).toBe("Unavailable");
      expect(error.textContent).not.toContain("camera.live");
      expect(error.querySelectorAll("button")).toHaveLength(2);
    }
    if (action === "close") dialog.close();
    if (action === "recording") dialog.shadowRoot!.querySelector<HTMLButtonElement>("#ring-view-tab-recording")!.click();
    dialog.hass = { ...hass };
    await vi.advanceTimersByTimeAsync(0);
    if (action === "ready") {
      const current = adapter()!;
      expect(current.muted).toBe(true);
      current.dispatchEvent(new CustomEvent("native-media-ready"));
      events.dispatchEvent(new Event("ready"));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(adapter()).toBe(current);
      expect(TestCameraStream.active).toBe(1);
    } else {
      expect(adapter()?.stateObj?.entity_id).not.toBe("camera.live");
    }
    expect(connection.removeEventListener).toHaveBeenCalledWith("ready", expect.any(Function));
  });

  it("rebinds the readiness listener if HA replaces its connection while waiting", async () => {
    const { dialog, connection, events, adapter } = await restore({ connected: false });
    const newEvents = new EventTarget();
    const replacement = {
      ...connection, connected: false,
      addEventListener: vi.fn((event: string, callback: () => void) => newEvents.addEventListener(event, callback)),
      removeEventListener: vi.fn((event: string, callback: () => void) => newEvents.removeEventListener(event, callback)),
    };
    dialog.hass = { ...dialog.hass!, connection: replacement };
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.removeEventListener).toHaveBeenCalledWith("ready", expect.any(Function));
    connection.connected = true;
    events.dispatchEvent(new Event("ready"));
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()).toBeNull();
    replacement.connected = true;
    newEvents.dispatchEvent(new Event("ready"));
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()).not.toBeNull();
    expect(replacement.removeEventListener).toHaveBeenCalledWith("ready", expect.any(Function));
  });

  it("cancels an automatic attempt if the app becomes hidden", async () => {
    const { adapter, visibility, resume } = await restore();
    expect(adapter()).not.toBeNull();
    visibility.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBeNull();
    expect(resume()).not.toBeNull();
    visibility.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBeNull();
  });

  it("does not mutate HA's readiness listener list during its event dispatch", async () => {
    const { connection, events, adapter } = await restore({ connected: false });
    let removedDuringDispatch = -1;
    events.addEventListener("ready", () => { removedDuringDispatch = connection.removeEventListener.mock.calls.length; });
    connection.connected = true;
    events.dispatchEvent(new Event("ready"));
    expect(removedDuringDispatch).toBe(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()).not.toBeNull();
    expect(connection.removeEventListener).toHaveBeenCalledWith("ready", expect.any(Function));
  });

  it("does not start during pagehide, but handles one persisted page return", async () => {
    const { adapter, connection, events } = await restore({ connected: false });
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    connection.connected = true;
    events.dispatchEvent(new Event("ready"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter()).toBeNull();
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await vi.advanceTimersByTimeAsync(0);
    const player = adapter();
    expect(player).not.toBeNull();
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(adapter()).toBe(player);
  });
});
