import { afterEach, expect, it, vi } from "vitest";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { RingViewConfig } from "../../src/types";
import { TestCameraStream } from "../setup";

function signal(host: EventTarget, name: string, detail: object) {
  host.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
}

class Player extends HTMLElement {
  static opaque = false;
  readonly stream = document.createElement("ha-camera-stream");
  readonly updateComplete = Promise.resolve();
  readonly mic = Object.assign(document.createElement("div"), {
    microphoneState: "off",
    async toggleMicrophone(this: HTMLElement & { microphoneState: string }) {
      this.microphoneState = this.microphoneState === "on" ? "off" : "on";
      signal(this, "microphone-changed", { state: this.microphoneState });
    },
  });
  connectedCallback() {
    if (Player.opaque) return;
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = '<div class="player"><div class="overlay"></div></div>';
    root.querySelector(".player")!.append(this.stream);
    this.stream.shadowRoot!.append(this.mic);
  }
  async toggleMicrophone() { await this.mic.toggleMicrophone(); }
}
customElements.define("ha-camera-player", Player);

async function start(options: Partial<RingViewConfig> = {}) {
  vi.stubGlobal("isSecureContext", true);
  Object.defineProperty(TestCameraStream.prototype, "toggleMicrophone", { configurable: true, value: async () => {} });
  TestCameraStream.autoLoad = false;
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = {
    states: { "camera.live": { state: "idle", entity_id: "camera.live", attributes: { supported_features: 2 } } },
    hassUrl: (path = "") => path,
    callWS: async () => ({ two_way_audio: true, frontend_stream_types: ["web_rtc"] }) as never,
  };
  document.body.append(dialog);
  dialog.showDialog({ mode: "live", config: normalizeConfig({
    live_entity: "camera.live", recording_entity: "camera.recording", two_way_audio: true, ...options,
  }) });
  await new Promise(resolve => setTimeout(resolve, 0));
  const adapter = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!;
  return { dialog, adapter, player: adapter.shadowRoot!.querySelector<Player>("ha-camera-player") };
}

afterEach(() => {
  document.body.replaceChildren();
  Player.opaque = false;
  Reflect.deleteProperty(TestCameraStream.prototype, "toggleMicrophone");
  vi.unstubAllGlobals();
});

it.each(["disconnect", "restart", "recover"])("requires a fresh Live hold after %s", async reason => {
  const { dialog, player } = await start({ door_entity: "lock.front", two_way_audio: false });
  const callService = vi.fn(async () => undefined);
  dialog.hass = { ...dialog.hass!, callService, states: { ...dialog.hass!.states,
    "lock.front": { entity_id: "lock.front", state: "locked", attributes: {} },
  } };
  const stream = player!.stream;
  const video = document.createElement("video");
  let ready = 3;
  Object.defineProperties(video, {
    readyState: { get: () => ready }, videoWidth: { get: () => ready ? 640 : 0 },
    videoHeight: { get: () => ready ? 480 : 0 },
  });
  stream.shadowRoot!.append(video);
  await new Promise(resolve => setTimeout(resolve, 0));
  const status = (disconnected?: string) =>
    signal(stream, "camera-stream-status-changed", { type: "web_rtc", disconnected });
  signal(stream, "stream-type-changed", { type: "web_rtc" });
  status();
  await dialog.updateComplete;
  const button = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".door-action")!;
  const hold = () => button.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  vi.useFakeTimers();
  try {
    expect(button.disabled).toBe(false);
    hold();
    await vi.advanceTimersByTimeAsync(800);
    if (reason === "disconnect") status("disconnected");
    else {
      ready = 0;
      video.dispatchEvent(new Event("emptied"));
    }
    const resume = () => {
      ready = 3;
      video.dispatchEvent(new Event("playing"));
      status();
    };
    if (reason === "recover") resume();
    await dialog.updateComplete;
    expect(button.disabled).toBe(reason !== "recover");
    await vi.advanceTimersByTimeAsync(801);
    expect(callService).not.toHaveBeenCalled();
    resume();
    await dialog.updateComplete;
    hold();
    await vi.advanceTimersByTimeAsync(1600);
    expect(callService).toHaveBeenCalledExactlyOnceWith("lock", "unlock", { entity_id: "lock.front" });
  } finally {
    vi.useRealTimers();
  }
});

it("updates the toolbar through native recovery and follows a replaced stream details badge", async () => {
  const { dialog, player } = await start();
  const overlay = player!.shadowRoot!.querySelector(".overlay")!;
  const root = dialog.shadowRoot!;
  const status = () => root.querySelector<HTMLElement>(".viewer-heading .toolbar-status");
  const connection = async (detail: object, text: string) => {
    signal(player!.stream, "camera-stream-status-changed", { type: "web_rtc", ...detail });
    await dialog.updateComplete;
    expect(status()?.textContent).toBe(text);
  };
  await connection({}, "Live");
  expect(status()?.localName).toBe("span");
  overlay.innerHTML = '<div class="row"><ha-camera-stream-badge></ha-camera-stream-badge></div>';
  const badge = overlay.querySelector("ha-camera-stream-badge")!;
  const show = vi.fn();
  badge.addEventListener("click", show);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(status()?.localName).toBe("button");
  status()!.click();
  expect(show).toHaveBeenCalledOnce();
  await connection({ connecting: true }, "Reconnecting…");
  await connection({ disconnected: "lost" }, "Disconnected");
  await connection({ unavailable: true }, "Unavailable");
  await connection({}, "Live");
  badge.remove();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(status()?.localName).toBe("span");
  expect(TestCameraStream.active).toBe(1);
});

it("handles visitor hover without reassigning the camera or disturbing the microphone", async () => {
  const { dialog, adapter, player } = await start();
  const camera = vi.fn();
  Object.defineProperty(player!, "stateObj", { set: camera });
  const dock = dialog.shadowRoot!.querySelector(".visitor-controls")!;
  for (const type of ["pointerenter", "pointerleave", "pointerenter"]) {
    dock.dispatchEvent(Object.assign(new Event(type), { pointerType: "mouse" }));
    await dialog.updateComplete;
    await adapter.updateComplete;
    expect(player!.hasAttribute("data-ring-view-visitor")).toBe(false);
  }
  expect(camera).not.toHaveBeenCalled();
  expect(player!.mic.microphoneState).toBe("off");
  expect(TestCameraStream.active).toBe(1);
  dialog.close();
  await dialog.updateComplete;
  expect(player!.hasAttribute("data-ring-view-visitor")).toBe(false);
});

it("limits badge suppression to the embedded player and cleans it up on close", async () => {
  const { dialog, player } = await start();
  const alignment = () => Array.from(player!.shadowRoot!.querySelectorAll("style"))
    .filter(style => style.textContent?.includes("ha-camera-stream-badge"));
  expect(alignment()).toHaveLength(1);
  dialog.close();
  await dialog.updateComplete;
  expect(alignment()).toHaveLength(0);
});

it("uses the HA viewer with one stream, one status, native controls and cancellable Talk", async () => {
  const { dialog, player, adapter } = await start();
  expect(player!.hasAttribute("fill")).toBe(true);
  expect(TestCameraStream.active).toBe(1);
  const root = dialog.shadowRoot!;
  expect(root.querySelector(".pip-action")).toBeNull();
  const stream = player!.stream;
  signal(stream, "camera-stream-status-changed", { type: "web_rtc", connecting: true });
  await dialog.updateComplete;
  expect(root.querySelector('[data-status="connecting"]')).not.toBeNull();
  expect(root.querySelector(".visitor-controls[data-native]")).not.toBeNull();
  signal(stream, "camera-capabilities-changed", { capabilities: { two_way_audio: true } });
  signal(stream, "stream-type-changed", { type: "web_rtc" });
  signal(stream, "camera-stream-status-changed", { type: "web_rtc", connecting: false });
  await dialog.updateComplete;
  expect(root.querySelector(".media-badge")).toBeNull();
  expect(root.querySelector(".toolbar-status")?.textContent).toBe("Live");
  const talk = root.querySelector<HTMLButtonElement>(".talk-action")!;
  expect(talk.disabled).toBe(false);
  talk.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  expect(player!.mic.microphoneState).toBe("on");
  talk.dispatchEvent(new KeyboardEvent("keyup", { key: " " }));
  expect(player!.mic.microphoneState).toBe("off");
  const video = document.createElement("video");
  stream.shadowRoot!.append(video);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(adapter.pictureSource?.video).toBe(video);
  talk.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  video.dispatchEvent(new Event("enterpictureinpicture"));
  expect(player!.mic.microphoneState).toBe("off");
  expect(TestCameraStream.active).toBe(1);
  dialog.close();
  await dialog.updateComplete;
  expect(TestCameraStream.active).toBe(0);
});

it.each([{ live_muted: true }, { show_pip_button: false }, { fit_mode: "cover" as const }])(
  "preserves playback settings via the stream fallback %j", async options => {
    const { adapter, player } = await start(options);
    expect(player).toBeNull();
    expect(adapter.shadowRoot!.querySelector("ha-camera-stream")).not.toBeNull();
    expect(TestCameraStream.active).toBe(1);
  },
);

it("falls back when the embedded stream cannot be observed", async () => {
  Player.opaque = true;
  const { adapter, player } = await start();
  expect(player).toBeNull();
  expect(adapter.shadowRoot!.querySelector("ha-camera-stream")).not.toBeNull();
  expect(TestCameraStream.active).toBe(1);
});

it("mirrors HA idle, pins active Talk and shows actions if native markup disappears", async () => {
  const { dialog, player } = await start();
  const surface = player!.shadowRoot!.querySelector(".player")!;
  const root = dialog.shadowRoot!;
  const sync = async () => {
    await Promise.resolve();
    await dialog.updateComplete;
    return root.querySelector(".visitor-controls")!.hasAttribute("data-idle");
  };
  signal(player!.stream, "stream-type-changed", { type: "web_rtc" });
  signal(player!.stream, "camera-stream-status-changed", { type: "web_rtc", connecting: false });
  expect(await sync()).toBe(false);
  surface.classList.add("idle");
  expect(await sync()).toBe(true);
  surface.classList.remove("idle");
  expect(await sync()).toBe(false);
  const talk = root.querySelector<HTMLButtonElement>(".talk-action")!;
  talk.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  surface.classList.add("idle");
  expect(await sync()).toBe(false);
  expect(root.querySelector(".status-note")?.textContent).toContain("Talking");
  expect(root.querySelector(".viewer-heading .toolbar-status")?.textContent).toBe("Live");
  talk.dispatchEvent(new KeyboardEvent("keyup", { key: " " }));
  expect(await sync()).toBe(true);
  expect(player!.mic.microphoneState).toBe("off");
  expect(player!.hasAttribute("data-ring-view-visitor")).toBe(false);
  surface.querySelector(".overlay")!.remove();
  expect(await sync()).toBe(false);
  expect(TestCameraStream.active).toBe(1);
});

it("keeps a native Live stream and puts the HTTPS hint in the status area", async () => {
  const { dialog, player } = await start({ show_action_button_labels: false });
  vi.stubGlobal("isSecureContext", false);
  signal(player!.stream, "stream-type-changed", { type: "web_rtc" });
  signal(player!.stream, "camera-stream-status-changed", { type: "web_rtc", connecting: false });
  await dialog.updateComplete;
  const root = dialog.shadowRoot!;
  expect(root.querySelector(".video-status .status-note")?.textContent).toContain("Talk requires HTTPS");
  expect(root.querySelector(".talk-action")?.getAttribute("aria-label")).toContain("Microphone access requires HTTPS.");
  expect(root.querySelector(".visitor-controls")!.textContent).not.toContain("HTTPS");
  expect(root.querySelector(".state-layer, .talk-reason, .media-badge")).toBeNull();
  player!.shadowRoot!.querySelector(".player")!.classList.add("idle");
  await Promise.resolve();
  await dialog.updateComplete;
  expect(root.querySelector(".status-note[data-idle]")).not.toBeNull();
  expect(player!.mic.microphoneState).toBe("off");
});
