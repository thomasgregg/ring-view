import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/index";
import { normalizeConfig } from "../../src/config";
import { resolveTalkbackProvider } from "../../src/media/talkback-provider";
import type { HomeAssistant, RingViewConfig } from "../../src/types";
import { TestCameraStream } from "../setup";

const live = "camera.front_live";
const native = { two_way_audio: true, frontend_stream_types: ["web_rtc"] };
const config = { recording_entity: "camera.front_recording", live_entity: live };

function makeHass(response: unknown = native, platform = "ring"): HomeAssistant {
  return {
    states: {
      [live]: { entity_id: live, state: "idle", attributes: { supported_features: 2 } },
      [config.recording_entity]: {
        entity_id: config.recording_entity, state: "idle", attributes: { entity_picture: "/still.jpg" },
      },
    },
    entities: { [live]: { entity_id: live, platform } },
    hassUrl: (path = "") => path,
    callWS: vi.fn(async () => response) as HomeAssistant["callWS"],
  };
}

function emit(target: EventTarget, name: string, detail: unknown): void {
  target.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
}

// Mirror HA's event order: toggle signals "connecting" before permission,
// and a second toggle while connecting cancels that specific request.
class FakeWebRtc extends HTMLElement {
  public microphoneState: "off" | "connecting" | "on" | "denied" = "off";
  public starts = 0;
  public stops = 0;
  private generation = 0;
  public completePermission = (_grant = true) => {};

  public async toggleMicrophone(): Promise<void> {
    const generation = ++this.generation;
    if (this.microphoneState === "on" || this.microphoneState === "connecting") {
      this.stops++;
      this.changeState("off");
      return;
    }
    this.starts++;
    this.changeState("connecting");
    this.completePermission = (grant = true) => {
      if (this.generation === generation) this.changeState(grant ? "on" : "denied");
    };
  }

  public changeState(value: FakeWebRtc["microphoneState"]): void {
    this.microphoneState = value;
    emit(this, "microphone-changed", { state: value });
  }
}
customElements.define("test-native-webrtc", FakeWebRtc);

function installNativeFrontend(): void {
  Object.defineProperty(TestCameraStream.prototype, "toggleMicrophone", {
    configurable: true,
    value(this: TestCameraStream) {
      return this.shadowRoot!.querySelector<FakeWebRtc>("test-native-webrtc")!.toggleMicrophone();
    },
  });
}

async function flush(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

function open(hass: HomeAssistant, options: Partial<RingViewConfig> = {}) {
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = hass;
  document.body.append(dialog);
  dialog.showDialog({ config: normalizeConfig({ ...config, two_way_audio: true, ...options }), mode: "live" });
  return dialog;
}

async function openNative(hass = makeHass(), inline = false) {
  const dialog = inline ? document.createElement("ring-view-dialog") : open(hass);
  if (inline) {
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showInline({
      mode: "live", start: "live",
      config: normalizeConfig({ ...config, two_way_audio: true, dashboard_behavior: "interactive" }),
    });
    dialog.setInlineVisible(true);
  }
  await flush();
  const adapter = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!;
  const stream = adapter.shadowRoot!.querySelector("ha-camera-stream")!;
  const player = document.createElement("test-native-webrtc") as FakeWebRtc;
  stream.shadowRoot!.append(player);
  emit(stream, "camera-capabilities-changed", { capabilities: native });
  emit(stream, "stream-type-changed", { type: "web_rtc" });
  await dialog.updateComplete;
  const button = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".talk-action")!;
  const press = () => button.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  const release = () => button.dispatchEvent(new KeyboardEvent("keyup", { key: " " }));
  return { dialog, adapter, stream, player, button, press, release };
}

beforeEach(() => {
  vi.stubGlobal("isSecureContext", true);
  installNativeFrontend();
});
afterEach(() => {
  document.body.replaceChildren();
  Reflect.deleteProperty(TestCameraStream.prototype, "toggleMicrophone");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("distinguishes a microphone request from a real video restart on first Talk", async () => {
  const { dialog, adapter, player, press, release } = await openNative();
  const badge = () => dialog.shadowRoot!.querySelector(".toolbar-status")?.getAttribute("data-status");
  expect(badge()).toBe("live");
  press();
  await dialog.updateComplete;
  expect(player.microphoneState).toBe("connecting");
  expect(badge()).toBe("live");
  emit(adapter, "native-video-restarting", true);
  await dialog.updateComplete;
  expect(badge()).toBe("reconnecting");
  player.completePermission();
  await dialog.updateComplete;
  expect(badge()).toBe("reconnecting");
  emit(adapter, "native-video-restarting", false);
  await dialog.updateComplete;
  expect(badge()).toBe("live");
  release();
  press();
  player.completePermission();
  await dialog.updateComplete;
  expect(badge()).toBe("live");
  release();
  expect(player.microphoneState).toBe("off");
  expect(TestCameraStream.active).toBe(1);
});

it("uses the dashboard Talk button alone while transmitting, including after a native restart", async () => {
  const { dialog, adapter, player, button, press, release } = await openNative(makeHass(), true);
  const status = () => dialog.shadowRoot!.querySelector(".dashboard-status");
  press();
  await dialog.updateComplete;
  expect(status()?.textContent).toContain("Requesting microphone");
  emit(adapter, "native-video-restarting", true);
  player.completePermission();
  await dialog.updateComplete;
  expect(status()?.textContent).toContain("Reconnecting");
  emit(adapter, "native-video-restarting", false);
  await dialog.updateComplete;
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(button.classList.contains("active")).toBe(true);
  expect(button.getAttribute("aria-label")).toBe("Release to stop");
  expect(status()).toBeNull();
  expect(dialog.shadowRoot!.querySelector(".sr-only[aria-live]")?.textContent).toContain("Talking");
  release();
  await dialog.updateComplete;
  expect(status()).toBeNull();
  expect(button.getAttribute("aria-pressed")).toBe("false");
  press();
  player.completePermission();
  await dialog.updateComplete;
  expect(status()).toBeNull();
  expect(button.getAttribute("aria-pressed")).toBe("true");
  release();
  expect([player.starts, player.stops, TestCameraStream.active]).toEqual([2, 2, 1]);
  dialog.stopInline();
});

it("clears a pending Live confirmation on a short Talk hold and still shows permission errors", async () => {
  const { dialog, button, press, release, player } = await openNative(makeHass(), true);
  const root = dialog.shadowRoot!;
  expect(root.querySelector(".dashboard-status [data-status=live]")).not.toBeNull();
  press();
  player.completePermission();
  await dialog.updateComplete;
  expect(root.querySelector(".dashboard-status")).toBeNull();
  release();
  await dialog.updateComplete;
  expect(root.querySelector(".dashboard-status")).toBeNull();
  press();
  player.completePermission(false);
  await dialog.updateComplete;
  expect(button.disabled).toBe(true);
  expect(root.querySelector(".dashboard-status [data-tone=warning]")?.textContent?.trim()).toBe(button.title);
  dialog.stopInline();
});

it("stops native Talk on external PiP entry and cancels pending permission", async () => {
  const { stream, player, press } = await openNative();
  const video = document.createElement("video");
  stream.shadowRoot!.append(video);
  await flush();
  press();
  expect(player.microphoneState).toBe("connecting");
  video.dispatchEvent(new Event("enterpictureinpicture"));
  player.completePermission();
  await flush();
  expect(player.microphoneState).toBe("off");
  expect(player.stops).toBe(1);
  expect(TestCameraStream.active).toBe(1);
});

describe("talkback provider negotiation", () => {
  it("migrates existing YAML to automatic and rejects misspelled provider values", () => {
    expect(normalizeConfig(config)).toMatchObject({ talkback_provider: "auto", two_way_audio: false });
    expect(() => normalizeConfig({ ...config, talkback_provider: "HA" } as unknown as RingViewConfig)).toThrow();
  });

  it.each(["ring", "generic"])("prefers native on a capable %s camera using only its Live entity", async platform => {
    const hass = makeHass(native, platform);
    expect(await resolveTalkbackProvider(hass, live, "auto")).toBe("home_assistant");
    expect(hass.callWS).toHaveBeenCalledExactlyOnceWith({ type: "camera/capabilities", entity_id: live });
  });

  it.each([
    { two_way_audio: false, frontend_stream_types: ["web_rtc"] },
    { frontend_stream_types: ["web_rtc"] },
    { two_way_audio: true, frontend_stream_types: ["hls"] },
    { two_way_audio: "true", frontend_stream_types: ["web_rtc"] },
    { two_way_audio: true, frontend_stream_types: "web_rtc" },
    null,
  ])("falls back only for official Ring and honors native-only with %j", async caps => {
    expect(await resolveTalkbackProvider(makeHass(caps), live, "auto")).toBe("ring_view");
    expect(await resolveTalkbackProvider(makeHass(caps, "mqtt"), live, "auto")).toBe("none");
    expect(await resolveTalkbackProvider(makeHass(caps), live, "home_assistant")).toBe("none");
  });

  it("does not probe HA when a user forces Ring View, or when the frontend lacks its microphone method", async () => {
    const hass = makeHass();
    expect(await resolveTalkbackProvider(hass, live, "ring_view")).toBe("ring_view");
    expect(await resolveTalkbackProvider(makeHass(native, "generic"), live, "ring_view")).toBe("none");
    Reflect.deleteProperty(TestCameraStream.prototype, "toggleMicrophone");
    expect(await resolveTalkbackProvider(hass, live, "auto")).toBe("ring_view");
    expect(hass.callWS).not.toHaveBeenCalled();
  });

  it("handles an old backend rejecting the command and a stalled capability read", async () => {
    vi.useFakeTimers();
    const hass = makeHass();
    vi.mocked(hass.callWS).mockRejectedValueOnce(new Error("unknown_command"))
      .mockImplementationOnce(() => new Promise(() => {}));
    expect(await resolveTalkbackProvider(hass, live, "auto")).toBe("ring_view");
    const result = resolveTalkbackProvider(hass, live, "home_assistant");
    await vi.advanceTimersByTimeAsync(2500);
    expect(await result).toBe("none");
  });

  it("keeps Live video without a mic when native is forced but unavailable", async () => {
    const dialog = open(makeHass({}), { talkback_provider: "home_assistant" });
    await flush();
    expect(TestCameraStream.active).toBe(1);
    expect(dialog.shadowRoot!.querySelector(".talk-action")).toBeNull();
    expect(dialog.shadowRoot!.textContent).toContain("Native talkback unavailable");
  });

  it("skips the probe and all microphone controls with two-way audio disabled", async () => {
    const hass = makeHass();
    const dialog = open(hass, { two_way_audio: false });
    await flush();
    expect(hass.callWS).not.toHaveBeenCalled();
    expect(TestCameraStream.active).toBe(1);
    expect(dialog.shadowRoot!.querySelector(".talk-action")).toBeNull();
  });

  it.each([true, false])("keeps the initial Ring action pair during detection (labels %s)", async labels => {
    let finish!: (caps: unknown) => void;
    const hass = makeHass();
    vi.mocked(hass.callWS).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    hass.states["lock.front_door"] = { entity_id: "lock.front_door", state: "locked", attributes: {} };
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showInline({
      mode: "live", start: "live",
      config: normalizeConfig({
        ...config, two_way_audio: true, dashboard_behavior: "interactive",
        show_action_button_labels: labels, door_entity: "lock.front_door",
        door_control_location: "dashboard_and_viewer",
      }),
    });
    dialog.setInlineVisible(true);
    await flush();
    const actions = () => Array.from(dialog.shadowRoot!.querySelectorAll<HTMLButtonElement>(".visitor-action"));
    const pending = actions();
    expect(pending).toHaveLength(2);
    expect(pending[0]!.textContent?.trim()).toBe(labels ? "Talk" : "");
    expect(pending.every(action => action.disabled)).toBe(true);
    expect(TestCameraStream.active).toBe(0);
    finish(native);
    await flush();
    expect(actions()[0]).toBe(pending[0]);
    expect(actions()[1]).toBe(pending[1]);
    expect(hass.callWS).toHaveBeenCalledTimes(1);
    dialog.stopInline();
  });

  it("does not promise Talk during detection when the camera has no fallback", async () => {
    let finish!: (caps: unknown) => void;
    const hass = makeHass({}, "generic");
    vi.mocked(hass.callWS).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const dialog = open(hass);
    await flush();
    expect(dialog.shadowRoot!.querySelector(".talk-action")).toBeNull();
    finish({});
    await flush();
    expect(dialog.shadowRoot!.querySelector(".talk-action")).toBeNull();
  });

  it("mounts no player while detecting and ignores a late result after reopening in Recording", async () => {
    let finish!: (caps: unknown) => void;
    const hass = makeHass();
    vi.mocked(hass.callWS).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const dialog = open(hass);
    await flush();
    expect(TestCameraStream.active).toBe(0);
    dialog.close();
    dialog.showDialog({ config: normalizeConfig(config), mode: "last_recording" });
    finish(native);
    await flush();
    expect(dialog.shadowRoot!.querySelector(".talk-action")).toBeNull();
    expect(dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")?.nativeTalkback).toBe(false);
    expect(hass.callWS).toHaveBeenCalledTimes(1);
  });
});

describe("native Hold to talk in the viewer", () => {
  it("opens silently, ignores repeated keydown, indicates actual transmission and stops exactly once per release", async () => {
    const { dialog, player, button, press, release } = await openNative();
    expect(player.starts).toBe(0);
    expect(button.disabled).toBe(false);
    expect(dialog.shadowRoot!.querySelector("ring-view-ring-webrtc-player")).toBeNull();
    press();
    press();
    await dialog.updateComplete;
    expect(button.getAttribute("aria-label")).toBe("Requesting microphone");
    expect(button.textContent?.trim()).toBe("Talk");
    expect(button.getAttribute("aria-pressed")).toBe("false");
    player.completePermission();
    await dialog.updateComplete;
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.textContent?.trim()).toBe("Talk");
    expect(button.title).toBe("Release to stop");
    expect(button.getAttribute("aria-label")).toBe("Release to stop");
    release();
    release();
    expect(player.microphoneState).toBe("off");
    expect([player.starts, player.stops]).toEqual([1, 1]);
    expect(TestCameraStream.active).toBe(1);
  });

  it.each(["pending", "transmitting"])("stops a %s keyboard hold when focus moves within the viewer", async phase => {
    const { dialog, button, player, press, release } = await openNative();
    button.focus();
    press();
    if (phase === "transmitting") player.completePermission();
    const close = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".close")!;
    close.focus();
    expect(dialog.shadowRoot!.activeElement).toBe(close);
    expect(player.microphoneState).toBe("off");
    close.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true }));
    player.completePermission();
    expect(player.microphoneState).toBe("off");
    expect(player.stops).toBe(1);
    button.focus();
    press();
    player.completePermission();
    expect(player.microphoneState).toBe("on");
    release();
  });

  it.each([
    [" ", "Space", "Enter", "Enter"],
    ["Enter", "Enter", " ", "Space"],
    ["Enter", "Enter", "Enter", "NumpadEnter"],
  ])("holds the mic for %s (%s) while %s (%s) is tapped", async (key, code, otherKey, otherCode) => {
    const { button, player } = await openNative();
    button.dispatchEvent(new KeyboardEvent("keydown", { key, code }));
    player.completePermission();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: otherKey, code: otherCode }));
    button.dispatchEvent(new KeyboardEvent("keyup", { key: otherKey, code: otherCode }));
    expect(player.microphoneState).toBe("on");
    button.dispatchEvent(new KeyboardEvent("keyup", { key, code }));
    expect(player.microphoneState).toBe("off");
    expect([player.starts, player.stops]).toEqual([1, 1]);
  });

  it("ignores an old permission grant during a second press and permits a fresh grant", async () => {
    const { player, press, release } = await openNative();
    press();
    const oldGrant = player.completePermission;
    release();
    press();
    oldGrant();
    expect(player.microphoneState).toBe("connecting");
    player.completePermission();
    expect(player.microphoneState).toBe("on");
    release();
    expect(player.microphoneState).toBe("off");
  });

  describe.each(["player", "companion"])("%s capture", source => {
    it.each(["release", "blur", "hidden", "pagehide", "recording", "close", "remove", "disconnect", "hls", "capability lost"])(
      "cancels a pending microphone and ignores late permission after %s", async action => {
        let disconnect!: () => void;
        const hass = makeHass();
        hass.connection = {
          subscribeMessage: async () => () => {},
          addEventListener: (name, handler) => { if (name === "disconnected") disconnect = handler; },
        };
        let connect!: (result: { session_id: string }) => void;
        const stop = vi.fn();
        if (source === "companion") {
          vi.stubGlobal("isSecureContext", false);
          hass.auth = { external: {
            config: { webrtc: { hasCameraMicrophoneStream: true } },
            sendMessage: () => new Promise(resolve => { connect = resolve; }),
            fireMessage: stop,
          } };
        }
        const { player, press, release, dialog, stream } = await openNative(hass);
        press();
        const grant = player.completePermission;
        switch (action) {
          case "release": release(); break;
          case "blur": window.dispatchEvent(new Event("blur")); break;
          case "hidden":
            vi.spyOn(document, "hidden", "get").mockReturnValue(true);
            document.dispatchEvent(new Event("visibilitychange"));
            vi.restoreAllMocks();
            break;
          case "pagehide": window.dispatchEvent(new Event("pagehide")); break;
          case "recording": dialog.shadowRoot!.querySelector<HTMLElement>("#ring-view-tab-recording")!.click(); break;
          case "close": dialog.close(); break;
          case "remove": dialog.remove(); break;
          case "disconnect": disconnect(); break;
          case "hls": emit(stream, "stream-type-changed", { type: "hls" }); break;
          case "capability lost": emit(stream, "camera-capabilities-changed", { capabilities: { two_way_audio: false } }); break;
        }
        if (source === "companion") {
          connect({ session_id: "late" });
          await flush();
          expect(stop.mock.calls).toEqual([[{ type: "webrtc/stream/stop", payload: { session_id: "late" } }]]);
          expect(player.starts).toBe(0);
          return;
        }
        grant();
        await flush();
        expect(player.microphoneState).toBe("off");
        expect(player.starts).toBe(1);
        expect(player.stops).toBe(1);
      },
    );
  });

  it("sends dashboard Talk to the live Reolink camera and releases it on removal", async () => {
    vi.stubGlobal("isSecureContext", false);
    const hass = makeHass(native, "reolink");
    const start = vi.fn(async () => ({ session_id: "inline" }));
    const stop = vi.fn();
    hass.auth = { external: {
      config: { webrtc: { hasCameraMicrophoneStream: true } }, sendMessage: start, fireMessage: stop,
    } };
    const { dialog, button, press, player } = await openNative(hass, true);
    expect(start).not.toHaveBeenCalled();
    press();
    await flush();
    expect(start).toHaveBeenCalledWith({ type: "webrtc/stream/start",
      payload: { stream_type: "microphone", entity_id: live } });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    dialog.remove();
    expect(stop.mock.calls).toEqual([[{ type: "webrtc/stream/stop", payload: { session_id: "inline" } }]]);
    expect(player.starts).toBe(0);
  });

  it("stops an unsolicited native retry after release without starting another microphone", async () => {
    const { player, press, release } = await openNative();
    press();
    player.completePermission();
    release();
    player.changeState("on");
    expect(player.microphoneState).toBe("off");
    expect(player.starts).toBe(1);
  });

  it("shows a denied permission, keeps video, and does not ask a second provider", async () => {
    const { dialog, button, player, press } = await openNative();
    press();
    player.completePermission(false);
    await dialog.updateComplete;
    expect(button.disabled).toBe(true);
    expect(button.title).toBe("Microphone permission denied.");
    expect(TestCameraStream.active).toBe(1);
    expect(dialog.shadowRoot!.querySelector("ring-view-ring-webrtc-player")).toBeNull();
  });

  it("requires secure context and a visible WebRTC stream, even if incoming audio is playing", async () => {
    vi.stubGlobal("isSecureContext", false);
    const { dialog, stream, button, player, press } = await openNative();
    expect(button.title).toContain("HTTPS");
    expect(dialog.shadowRoot!.querySelector(".status-note[data-tone=warning]")?.textContent).toContain("HTTPS");
    expect(button.disabled).toBe(true);
    press();
    vi.stubGlobal("isSecureContext", true);
    emit(stream, "stream-type-changed", { type: "hls" });
    emit(stream, "streams", { hasAudio: true, hasVideo: true });
    await dialog.updateComplete;
    expect(button.disabled).toBe(true);
    expect(button.title).toContain("WebRTC");
    expect(dialog.shadowRoot!.querySelector(".status-note[data-tone=warning]")?.textContent).toContain("WebRTC");
    expect(player.starts).toBe(0);
  });
});
