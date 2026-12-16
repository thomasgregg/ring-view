import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../../src/index";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { CameraMode } from "../../src/types";
import { TestCameraStream } from "../setup";

let owner: HTMLVideoElement | undefined;
const exit = vi.fn(async () => {
  const old = owner;
  owner = undefined;
  old?.dispatchEvent(new Event("leavepictureinpicture"));
});
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
function hide(hidden: boolean) {
  Object.defineProperties(document, {
    hidden: { configurable: true, value: hidden },
    visibilityState: { configurable: true, value: hidden ? "hidden" : "visible" },
  });
  document.dispatchEvent(new Event("visibilitychange"));
}
function simulateVideo(video: HTMLVideoElement, width = 640) {
  const request = vi.fn(async () => {
    if (owner) await exit();
    owner = video;
    video.dispatchEvent(new Event("enterpictureinpicture"));
  });
  Object.defineProperties(video, {
    videoWidth: { configurable: true, value: width },
    videoHeight: { configurable: true, value: 360 },
    readyState: { configurable: true, value: 4 },
    requestPictureInPicture: { value: request, configurable: true },
  });
  video.dispatchEvent(new Event("loadedmetadata"));
  return request;
}
async function mount(mode: CameraMode = "live", inline = false, width = 640, showPip?: boolean, layout?: "overlay" | "toolbar" | "bottom") {
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = {
    states: {
      "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
      "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: { video_url: "/clip.mp4" } },
    },
    hassUrl: (path = "") => path, callWS: async () => ({}) as never,
  };
  document.body.append(dialog);
  const config = normalizeConfig({ dashboard_controls: true, dashboard_tap_action: "play",
    recording_entity: "camera.clip", live_entity: "camera.live", show_pip_button: showPip,
    dashboard_control_layout: layout,
  });
  if (inline) {
    dialog.showInline({ config, mode, start: mode });
    dialog.setInlineVisible(true);
  } else dialog.showDialog({ config, mode });
  await flush();
  const root = dialog.shadowRoot!;
  const stream = root.querySelector("ring-view-native-camera-adapter")?.shadowRoot
    ?.querySelector("ha-camera-stream");
  const video = root.querySelector<HTMLVideoElement>("video") ?? document.createElement("video");
  const request = simulateVideo(video, width);
  if (stream) stream.shadowRoot!.append(video);
  else video.dispatchEvent(new Event("canplay"));
  await flush();
  const button = () => root.querySelector<HTMLButtonElement>(".pip-action");
  return { dialog, root, stream, video, request, button };
}

beforeEach(() => {
  owner = undefined;
  exit.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  Object.defineProperties(document, {
    pictureInPictureEnabled: { configurable: true, value: true },
    exitPictureInPicture: { configurable: true, value: exit },
    pictureInPictureElement: { configurable: true, get: () => owner ? document.body : null },
  });
  Object.defineProperty(ShadowRoot.prototype, "pictureInPictureElement", {
    configurable: true, get() { return owner?.getRootNode() === this ? owner : null; },
  });
});
afterEach(() => {
  Reflect.deleteProperty(HTMLVideoElement.prototype, "requestPictureInPicture");
  Reflect.deleteProperty(HTMLCanvasElement.prototype, "captureStream");
  document.body.replaceChildren();
  vi.restoreAllMocks();
  for (const key of ["hidden", "visibilityState", "pictureInPictureEnabled", "pictureInPictureElement", "exitPictureInPicture"]) {
    Reflect.deleteProperty(document, key);
  }
  Reflect.deleteProperty(ShadowRoot.prototype, "pictureInPictureElement");
});

for (const mode of ["live", "last_recording"] as const) {
  it.each(["toolbar", "bottom"] as const)("uses %s for " + mode + " PiP without replacing the video", async layout => {
    const { root, video, button } = await mount(mode, true, 640, true, layout);
    expect(root.querySelector(".viewer-header .pip-action.chrome-action")).toBe(button());
    expect(root.querySelector(".body .pip-action")).toBeNull();
    if (mode === "last_recording") expect(video.controls).toBe(true);
    else expect(root.querySelector("ring-view-native-camera-adapter")?.expandedLive).toBe(false);
    button()!.click();
    await flush();
    expect(owner).toBe(video);
    expect(root.querySelector(".dashboard-toolbar")?.hasAttribute("inert")).toBe(true);
    await exit();
    await flush();
    expect(video.isConnected).toBe(true);
    expect(root.querySelector(".dashboard-toolbar")?.hasAttribute("inert")).toBe(false);
  });

  it.each([true, false])("hides the PiP button for " + mode + " without reserving space, inline %s", async inline => {
    const { button, root, video } = await mount(mode, inline, 0, false);
    expect(button()).toBeNull();
    simulateVideo(video);
    await flush();
    expect(video.isConnected).toBe(true);
    expect(button()).toBeNull();
    expect(root.querySelector(".has-pip, .camera-actions")).toBeNull();
    expect(root.querySelector(inline ? ".expand" : ".close")).toBeTruthy();
  });

  it.each(["scroll", "inline hidden", "viewer hidden"])("retains the same " + mode + " in PiP on %s and disposes on external exit", async trigger => {
    const { dialog, video, button } = await mount(mode, trigger !== "viewer hidden");
    video.currentTime = 18;
    const muted = video.muted;
    button()!.click();
    await flush();
    expect(button()?.getAttribute("aria-pressed")).toBe("true");
    if (trigger === "scroll") dialog.setInlineVisible(false);
    else hide(true);
    await flush();
    expect(owner).toBe(video);
    expect(video.isConnected).toBe(true);
    expect(video.currentTime).toBe(18);
    expect(video.muted).toBe(muted);
    expect(TestCameraStream.active).toBe(mode === "live" ? 1 : 0);
    await exit();
    await flush();
    expect(video.isConnected).toBe(false);
    expect(TestCameraStream.active).toBe(0);
  });
}

it("uses HA's request, follows external entry and leaves a visible player mounted", async () => {
  const { stream, video, request, button } = await mount();
  const native = vi.fn(request);
  Object.assign(stream!, { videoElement: video, requestPictureInPicture: native });
  button()!.click();
  await flush();
  expect(native).toHaveBeenCalledOnce();
  button()!.click();
  await flush();
  expect(exit).toHaveBeenCalledOnce();
  expect(video.isConnected).toBe(true);
  await request();
  await flush();
  expect(button()?.title).toBe("Exit picture-in-picture");
});

it("hides the action without video metadata, with a disabled video or a blocked API", async () => {
  const { button, video, dialog } = await mount("live", false, 0);
  expect(button()).toBeNull();
  simulateVideo(video);
  await flush();
  expect(button()).toBeTruthy();
  video.disablePictureInPicture = true;
  dialog.requestUpdate();
  await flush();
  expect(button()).toBeNull();
  video.disablePictureInPicture = false;
  Object.defineProperty(document, "pictureInPictureEnabled", { value: false });
  dialog.requestUpdate();
  await flush();
  expect(button()).toBeNull();
});

it.each(["NotAllowedError", "InvalidStateError", "NotSupportedError"])(
  "reports recording PiP failures without exposing the URL or changing playback (%s)", async name => {
    const { video, request, button, root } = await mount("last_recording", true);
    video.currentTime = 9;
    request.mockRejectedValueOnce(new DOMException("https://test.invalid/?secret", name));
    button()!.click();
    await flush();
    const message = root.querySelector('[role="alert"]')?.textContent;
    expect(message).toContain("Could not switch");
    expect(message).not.toContain("secret");
    expect(video.currentTime).toBe(9);
    expect(video.isConnected).toBe(true);
    expect(request).toHaveBeenCalledOnce();
  },
);

it.each([true, false])("retains a seekable Ring video and PiP after a failed first load, inline %s", async inline => {
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = {
    entities: { "camera.clip": { entity_id: "camera.clip", platform: "ring" } },
    states: { "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: { video_url: "/clip.mp4" } } },
    hassUrl: (path = "") => path, callWS: async () => ({}) as never,
  };
  document.body.append(dialog);
  const config = normalizeConfig({ dashboard_controls: true, dashboard_tap_action: "play", recording_entity: "camera.clip", live_entity: "camera.clip" });
  if (inline) {
    dialog.showInline({ config, mode: "last_recording", start: "last_recording" });
    dialog.setInlineVisible(true);
  } else dialog.showDialog({ config, mode: "last_recording" });
  await flush();
  const root = dialog.shadowRoot!;
  const first = root.querySelector("video")!;
  first.dispatchEvent(new Event("error"));
  await flush();
  const retry = root.querySelector("video")!;
  expect(retry).not.toBe(first);
  expect(retry.src).toBe(first.src);
  expect(retry.controls).toBe(true);
  first.dispatchEvent(new Event("error"));
  const request = simulateVideo(retry);
  retry.dispatchEvent(new Event("canplay"));
  await flush();
  retry.currentTime = 7;
  root.querySelector<HTMLButtonElement>(".pip-action")!.click();
  expect(request).toHaveBeenCalledOnce();
  await flush();
  expect(owner).toBe(retry);
  expect(retry.currentTime).toBe(7);
  expect(retry.isConnected).toBe(true);
});

it("handles rejection and double presses without restarting the camera", async () => {
  const { button, request, video, root } = await mount();
  request.mockRejectedValueOnce(new Error("denied"));
  button()!.click();
  button()!.click();
  await flush();
  expect(request).toHaveBeenCalledOnce();
  expect(root.querySelector('[role="alert"]')?.textContent).toContain("Could not switch");
  expect(video.isConnected).toBe(true);
  button()!.click();
  await flush();
  expect(owner).toBe(video);
  expect(root.querySelector('[role="alert"]')).toBeNull();
});

it("drops a replaced native renderer and ignores its late events", async () => {
  const { stream, video, button } = await mount();
  button()!.click();
  await flush();
  const next = document.createElement("video");
  simulateVideo(next);
  stream!.shadowRoot!.replaceChildren(next);
  await flush();
  video.dispatchEvent(new Event("enterpictureinpicture"));
  expect(button()?.getAttribute("aria-pressed")).toBe("false");
  button()!.click();
  await flush();
  expect(owner).toBe(next);
});

it.each(["close", "switch", "pagehide", "unavailable"])("ends the owning window on %s", async action => {
  const { root, button, dialog } = await mount();
  button()!.click();
  await flush();
  if (action === "close") dialog.close();
  if (action === "switch") root.querySelector<HTMLButtonElement>(".mode-button.recording")!.click();
  if (action === "pagehide") window.dispatchEvent(new Event("pagehide"));
  if (action === "unavailable") dialog.hass = { ...dialog.hass!, states: {} };
  await flush();
  expect(exit).toHaveBeenCalledOnce();
  expect(owner).toBeUndefined();
});

it("never keeps a second card alive or exits another card's PiP", async () => {
  const first = await mount("last_recording", true);
  const second = await mount("live", true);
  first.button()!.click();
  await flush();
  second.dialog.setInlineVisible(false);
  await flush();
  expect(second.video.isConnected).toBe(false);
  expect(owner).toBe(first.video);
  expect(exit).not.toHaveBeenCalled();
});

it("cancels a door hold even if the page never loses focus", async () => {
  const { dialog } = await mount();
  const callService = vi.fn(async () => undefined);
  dialog.hass = {
    ...dialog.hass!, callService,
    states: {
      ...dialog.hass!.states,
      "lock.front": { entity_id: "lock.front", state: "locked", attributes: {} },
    },
  };
  dialog.showDialog({
    mode: "live",
    config: normalizeConfig({
      recording_entity: "camera.clip", live_entity: "camera.live", door_entity: "lock.front",
    }),
  });
  await flush();
  const stream = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!
    .shadowRoot!.querySelector("ha-camera-stream")!;
  const video = document.createElement("video");
  simulateVideo(video);
  stream.shadowRoot!.append(video);
  await flush();
  vi.useFakeTimers();
  try {
    const door = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".door-action")!;
    door.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    await dialog.updateComplete;
    expect(door.classList.contains("holding")).toBe(true);
    dialog.shadowRoot!.querySelector<HTMLButtonElement>(".pip-action")!.click();
    await vi.advanceTimersByTimeAsync(2000);
    expect(owner).toBe(video);
    expect(door.classList.contains("holding")).toBe(false);
    expect(callService).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it("allows HA to prepare its own MJPEG video only on a user click", async () => {
  const { stream, button } = await mount();
  const player = document.createElement("ha-mjpeg-player");
  const video = document.createElement("video");
  const request = simulateVideo(video, 0);
  player.attachShadow({ mode: "open" }).append(video);
  Object.assign(stream!, { videoElement: video, requestPictureInPicture: request });
  stream!.shadowRoot!.replaceChildren(player);
  await flush();
  expect(request).not.toHaveBeenCalled();
  button()!.click();
  await flush();
  expect(request).toHaveBeenCalledOnce();
  expect(owner).toBe(video);
});

it.each(["NotSupportedError", "NotAllowedError"])(
  "keeps the recording open after an HA player PiP failure (%s)", async name => {
    const { root, video: direct, button } = await mount("last_recording", true);
    direct.dispatchEvent(new Event("error"));
    await flush();
    const stream = root.querySelector("ring-view-native-camera-adapter")!.shadowRoot!
      .querySelector("ha-camera-stream")!;
    const player = document.createElement("ha-mjpeg-player");
    const video = document.createElement("video");
    const request = simulateVideo(video, 0);
    request.mockRejectedValueOnce(new DOMException("secret", name));
    player.attachShadow({ mode: "open" }).append(video);
    Object.assign(stream, { videoElement: video, requestPictureInPicture: request });
    stream.shadowRoot!.replaceChildren(player);
    await flush();
    button()!.click();
    await flush();
    expect(request).toHaveBeenCalledOnce();
    const message = root.querySelector('[role="alert"]')?.textContent;
    expect(message).toContain("Could not switch");
    expect(message).not.toContain("secret");
    expect(video.isConnected).toBe(true);
  },
);

async function mountPhoneBackup(inline = true) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
  const stop = vi.fn();
  const drawImage = vi.fn();
  const captureStream = vi.fn(() => ({ getTracks: () => [{ stop }] }));
  Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", { configurable: true, value: captureStream });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  const { root, video: direct, button, dialog } = await mount("last_recording", inline);
  direct.dispatchEvent(new Event("error"));
  await flush();
  const stream = root.querySelector("ring-view-native-camera-adapter")!.shadowRoot!
    .querySelector("ha-camera-stream")!;
  const player = document.createElement("ha-mjpeg-player");
  const image = document.createElement("img");
  Object.defineProperties(image, { naturalWidth: { value: 1920 }, naturalHeight: { value: 1080 } });
  const original = document.createElement("video");
  const nativeRequest = simulateVideo(original, 0);
  player.attachShadow({ mode: "open" }).append(image, original);
  Object.assign(stream, { videoElement: original, requestPictureInPicture: nativeRequest });
  stream.shadowRoot!.replaceChildren(player);
  await flush();
  const video = root.querySelector("video")!;
  expect(video).toBeTruthy();
  const request = simulateVideo(video, 0);
  const ready = () => Object.defineProperties(video, {
    paused: { value: false, configurable: true },
    videoWidth: { value: 1280, configurable: true },
  });
  const down = () => button()!.dispatchEvent(new MouseEvent("pointerdown", { button: 0 }));
  await flush();
  return { button, root, dialog, video, request, ready, stop, captureStream, drawImage, nativeRequest, original, down };
}

it.each([true, false])("requests iOS MJPEG PiP synchronously when prepared, inline %s", async inline => {
  const { down, ready, button, video, request, stop, captureStream, nativeRequest, original } = await mountPhoneBackup(inline);
  expect(captureStream).not.toHaveBeenCalled();
  down();
  expect(captureStream).toHaveBeenCalledOnce();
  expect(video.muted && video.playsInline).toBe(true);
  expect(request).not.toHaveBeenCalled();
  ready();
  button()!.click();
  expect(request).toHaveBeenCalledOnce();
  await flush();
  expect(owner).toBe(video);
  expect(nativeRequest).not.toHaveBeenCalled();
  expect(original.srcObject).toBeFalsy();
  await exit();
  expect(stop).toHaveBeenCalledOnce();
  expect(video.srcObject).toBeNull();
});

it("retains a prepared stream for a fresh iOS tap after an asynchronous denial", async () => {
  const { button, root, ready, request, captureStream, video } = await mountPhoneBackup();
  request.mockRejectedValueOnce(new DOMException("secret", "NotAllowedError"));
  button()!.click();
  await flush();
  expect(root.textContent).toContain("Tap PiP again");
  expect(root.textContent).not.toContain("secret");
  ready();
  button()!.click();
  expect(request).toHaveBeenCalledTimes(2);
  await flush();
  expect(owner).toBe(video);
  expect(captureStream).toHaveBeenCalledOnce();
  expect(root.textContent).not.toContain("Tap PiP again");
});

it("skips an unactivated iOS request and never loops the second tap prompt", async () => {
  const { button, root, stop, request } = await mountPhoneBackup();
  const prior = Object.getOwnPropertyDescriptor(navigator, "userActivation");
  Object.defineProperty(navigator, "userActivation", { configurable: true, value: { isActive: false } });
  try {
    button()!.click();
    await flush();
    expect(request).not.toHaveBeenCalled();
    expect(root.textContent).toContain("Tap PiP again");
    request.mockRejectedValueOnce(new DOMException("secret", "NotAllowedError"));
    button()!.click();
    await flush();
    expect(request).toHaveBeenCalledOnce();
    expect(root.textContent).toContain("Could not switch");
    expect(root.textContent).not.toContain("Tap PiP again");
    expect(stop).toHaveBeenCalledOnce();
  } finally {
    if (prior) Object.defineProperty(navigator, "userActivation", prior);
    else Reflect.deleteProperty(navigator, "userActivation");
  }
});

it("ignores delayed iOS playback after the recording has been closed", async () => {
  const { button, dialog, request, stop } = await mountPhoneBackup();
  let resolve!: () => void;
  vi.mocked(HTMLMediaElement.prototype.play).mockReturnValueOnce(new Promise<void>(done => { resolve = done; }));
  button()!.click();
  dialog.remove();
  resolve();
  await flush();
  expect(request).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledOnce();
});

it("releases the canvas if iOS denies playback", async () => {
  const { button, root, stop, request } = await mountPhoneBackup();
  vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException("secret", "NotAllowedError"));
  button()!.click();
  await flush();
  expect(root.textContent).toContain("Could not switch");
  expect(request).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledOnce();
});

it("stops a cancelled iOS touch and disposes the next preparation on disconnect", async () => {
  const { down, dialog, video, request, stop, drawImage } = await mountPhoneBackup();
  vi.useFakeTimers();
  try {
    down();
    vi.advanceTimersByTime(10100);
    expect(stop).toHaveBeenCalledOnce();
    drawImage.mockClear();
    vi.advanceTimersByTime(100);
    expect(drawImage).not.toHaveBeenCalled();
    down();
    dialog.remove();
    expect(stop).toHaveBeenCalledTimes(2);
    expect(video.isConnected).toBe(false);
    expect(request).not.toHaveBeenCalled();
  } finally { vi.useRealTimers(); }
});

it("ignores an old rejection after changing from Live to Recording", async () => {
  const { button, request, root } = await mount();
  let reject!: () => void;
  request.mockImplementationOnce(() => new Promise<void>((_, fail) => { reject = fail; }));
  button()!.click();
  root.querySelector<HTMLButtonElement>(".mode-button.recording")!.click();
  await flush();
  reject();
  await flush();
  expect(root.querySelector('[role="alert"]')).toBeNull();
  expect(root.querySelector(".video-fallback")).toBeTruthy();
});

it.each(["live", "last_recording"] as const)("minimizes and restores the same %s video", async mode => {
  const { root, dialog, video, button } = await mount(mode);
  video.currentTime = 27;
  button()!.click();
  await flush();
  expect(dialog.minimized).toBe(true);
  expect(root.querySelector(".backdrop")).toBeNull();
  expect(root.querySelector(".dialog[inert][aria-hidden=true]")).toBeTruthy();
  expect(owner).toBe(video);
  dialog.returnPicture();
  await flush();
  expect(dialog.minimized).toBe(false);
  expect(root.querySelector(".dialog[aria-modal=true]")).toBeTruthy();
  expect(video.isConnected).toBe(true);
  expect(video.currentTime).toBe(27);
  expect(exit).toHaveBeenCalledOnce();
});

it("keeps the expanded player through HA navigation and releases it on PiP exit", async () => {
  const { dialog, button, video, root } = await mount();
  const poster = root.querySelector<HTMLImageElement>(".poster")!;
  poster.dispatchEvent(new Event("load"));
  await flush();
  expect(poster.style.visibility).toBe("visible");
  button()!.click();
  await flush();
  expect(dialog.closeDialog()).toBe(true);
  history.replaceState(null, "", "/different-dashboard");
  window.dispatchEvent(new Event("location-changed"));
  poster.dispatchEvent(new Event("load"));
  await flush();
  expect(poster.style.visibility).toBe("hidden");
  expect(owner).toBe(video);
  expect(exit).not.toHaveBeenCalled();
  expect(TestCameraStream.active).toBe(1);
  await exit();
  await flush();
  expect(location.pathname).toBe("/different-dashboard");
  expect(dialog.open).toBe(false);
  expect(TestCameraStream.active).toBe(0);
});

it.each(["hidden", "navigation", "other dialog"])("does not reopen on PiP exit after %s", async reason => {
  const { dialog, video, button } = await mount();
  button()!.click();
  await flush();
  const url = location.href;
  const state = history.state;
  try {
    if (reason === "hidden") hide(true);
    if (reason === "navigation") history.replaceState(null, "", "/different-dashboard");
    if (reason === "other dialog") history.replaceState({ dialog: "more-info" }, "");
    await exit();
    await flush();
    hide(false);
    await flush();
    expect(dialog.minimized).toBe(false);
    expect(video.isConnected).toBe(false);
    expect(dialog.shadowRoot!.querySelector(".dialog")).toBeNull();
    if (reason === "other dialog") expect(history.state.dialog).toBe("more-info");
    if (reason === "navigation") expect(location.pathname).toBe("/different-dashboard");
  } finally {
    history.replaceState(state, "", url);
  }
});

it("updates the dashboard return action without an entity change", async () => {
  const { dialog, button, video } = await mount();
  const card = document.createElement("ring-view");
  card.setConfig({ live_entity: "camera.live", recording_entity: "camera.clip" });
  card.hass = dialog.hass;
  document.body.append(card);
  await flush();
  const preview = card.shadowRoot!.querySelector<HTMLElement>(".preview")!;
  button()!.click();
  await flush();
  expect(preview.getAttribute("aria-label")).toBe("Return to viewer");
  expect(preview.querySelector(".picture-badge")).toBeTruthy();
  preview.click();
  await flush();
  expect(dialog.minimized).toBe(false);
  expect(preview.querySelector(".picture-badge")).toBeNull();
  expect(video.isConnected).toBe(true);
});

it("returns through the dialog manager without starting another stream", async () => {
  const card = document.createElement("ring-view");
  card.setConfig({ live_entity: "camera.live", recording_entity: "camera.clip", default_mode: "live" });
  card.hass = {
    states: {
      "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
      "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: {} },
    },
    hassUrl: (path = "") => path, callWS: async () => ({}) as never,
  };
  document.body.append(card);
  await flush();
  const preview = card.shadowRoot!.querySelector<HTMLElement>(".preview")!;
  preview.click();
  await flush();
  const dialog = document.querySelector("ring-view-dialog")!;
  const stream = dialog.shadowRoot!.querySelector("ring-view-native-camera-adapter")!
    .shadowRoot!.querySelector("ha-camera-stream")!;
  const video = document.createElement("video");
  simulateVideo(video);
  stream.shadowRoot!.append(video);
  await flush();
  expect(history.state.dialog).toBe("ring-view-dialog");
  dialog.shadowRoot!.querySelector<HTMLButtonElement>(".pip-action")!.click();
  await vi.waitFor(() => expect(history.state?.dialog).toBeUndefined());
  expect(location.search).toBe("");
  expect(dialog.minimized).toBe(true);
  preview.click();
  await flush();
  expect(history.state.dialog).toBe("ring-view-dialog");
  expect(location.search).toContain("ring-view-mode=live");
  expect(dialog.minimized).toBe(false);
  expect(video.isConnected).toBe(true);
  expect(TestCameraStream.active).toBe(1);
  dialog.close();
  await vi.waitFor(() => expect(history.state?.dialog).toBeUndefined());
  expect(TestCameraStream.active).toBe(0);
});

it("immediately replaces inline controls with Return to viewer without unloading the video", async () => {
  const { root, video, button } = await mount("live", true);
  button()!.click();
  await flush();
  expect(root.querySelector(".dialog")!.hasAttribute("inert")).toBe(true);
  const back = root.querySelector<HTMLButtonElement>(".picture-return")!;
  expect(back.textContent).toContain("Return to viewer");
  back.click();
  await flush();
  expect(owner).toBeUndefined();
  expect(video.isConnected).toBe(true);
  expect(root.querySelector(".dialog")!.hasAttribute("inert")).toBe(false);
  expect(root.querySelector(".picture-return")).toBeNull();
});

it.each(["loadeddata", "canplay", "playing"])(
  "exposes initial recording PiP when width first becomes available at %s without switching modes",
  async signal => {
    enableBrowserPip();
    const first = await mount("last_recording", true, 0);
    const second = await mount("last_recording", true, 0);
    expect(first.button()?.disabled).toBe(true);
    Object.defineProperty(first.video, "videoWidth", { configurable: true, value: 640 });
    first.video.dispatchEvent(new Event(signal));
    await flush();
    expect(first.button()?.disabled).toBe(false);
    expect(second.button()?.disabled).toBe(true);
    first.button()!.click();
    await flush();
    expect(owner).toBe(first.video);
    expect(second.request).not.toHaveBeenCalled();
  },
);

function enableBrowserPip() {
  Object.defineProperty(HTMLVideoElement.prototype, "requestPictureInPicture", {
    configurable: true, value: vi.fn(),
  });
}

it.each(["live", "last_recording"] as const)("reserves disabled PiP on the idle %s dashboard without starting playback", async mode => {
  enableBrowserPip();
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = {
    states: {
      "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: { video_url: "/clip.mp4" } },
    },
    hassUrl: (path = "") => path, callWS: async () => ({}) as never,
  };
  document.body.append(dialog);
  const config = normalizeConfig({ dashboard_controls: true, dashboard_tap_action: "play", recording_entity: "camera.clip", live_entity: "camera.clip" });
  dialog.showInline({ config, mode, start: "on_demand" });
  dialog.setInlineVisible(true);
  await flush();
  const root = dialog.shadowRoot!;
  const pip = root.querySelector<HTMLButtonElement>(".pip-action")!;
  expect(pip?.disabled).toBe(true);
  expect(pip.getAttribute("aria-disabled")).toBe("true");
  expect(pip.title).toBe("Picture-in-picture available when video is ready");
  pip.click();
  await flush();
  expect(HTMLVideoElement.prototype.requestPictureInPicture).not.toHaveBeenCalled();
  expect(root.querySelector("video, ring-view-native-camera-adapter, .media-badge")).toBeNull();
  expect(TestCameraStream.active).toBe(0);
  root.querySelector<HTMLButtonElement>(".initial-start-surface")!.click();
  await flush();
  const stream = root.querySelector("ring-view-native-camera-adapter")?.shadowRoot?.querySelector("ha-camera-stream");
  const video = root.querySelector("video") ?? document.createElement("video");
  if (stream) stream.shadowRoot!.append(video);
  simulateVideo(video);
  video.dispatchEvent(new Event("canplay"));
  await flush();
  expect(root.querySelector(".pip-action")).toBe(pip);
  expect(pip.disabled).toBe(false);
  expect(pip.getAttribute("aria-disabled")).toBe("false");
  if (mode === "last_recording") expect(root.querySelector(".media-badge")).toBeNull();
  expect(TestCameraStream.active).toBe(mode === "live" ? 1 : 0);
  dialog.stopInline();
});

it.each(["hidden", "blocked", "missing API"] as const)("omits idle PiP when %s", async reason => {
  if (reason !== "missing API") enableBrowserPip();
  if (reason === "blocked") Object.defineProperty(document, "pictureInPictureEnabled", { value: false });
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = { states: {}, hassUrl: (path = "") => path, callWS: async () => ({}) as never };
  document.body.append(dialog);
  const config = normalizeConfig({ dashboard_controls: true, dashboard_tap_action: "play", recording_entity: "camera.clip", live_entity: "camera.live", show_pip_button: reason !== "hidden" });
  dialog.showInline({ config, mode: "last_recording", start: "on_demand" });
  dialog.setInlineVisible(true);
  await flush();
  expect(dialog.shadowRoot!.querySelector(".pip-action, .has-pip")).toBeNull();
  dialog.stopInline();
});
