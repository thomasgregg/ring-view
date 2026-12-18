import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/index";
import type { HomeAssistant, RingViewConfig } from "../../src/types";
import { TestCameraStream } from "../setup";

const front = "camera.front";
const other = "camera.other";
const url = (token: string) => "/api/camera_proxy/camera.front?token=" + token;
const camera = (entity_id: string, token = "a", state = "idle") => ({
  entity_id, state, attributes: { entity_picture: url(token), supported_features: 2 },
});
const flush = () => vi.advanceTimersByTimeAsync(0);
const images: HTMLImageElement[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  images.length = 0;
  vi.stubGlobal("Image", class {
    constructor() {
      const image = document.createElement("img");
      images.push(image);
      return image;
    }
  });
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mount(inline = true, config: Partial<RingViewConfig> = {}, overrides: Partial<HomeAssistant> = {}) {
  const card = document.createElement("ring-view");
  const input = {
    ...(config.recording_entity && config.live_entity
      ? { recording_entity: config.recording_entity, live_entity: config.live_entity }
      : { entity: front }),
    dashboard_controls: inline,
    dashboard_tap_action: inline ? "play" as const : "fullscreen" as const,
    ...config,
  };
  card.setConfig(input);
  card.hass = {
    states: { [front]: camera(front), [other]: camera(other) },
    hassUrl: (path = "") => path, callWS: async () => ({}) as never,
    ...overrides,
  };
  document.body.append(card);
  await flush();
  const root = inline ? card.shadowRoot!.querySelector("ring-view-dialog")!.shadowRoot! : card.shadowRoot!;
  const poster = () => root.querySelector<HTMLImageElement>("img.poster");
  const status = () => root.querySelector(".preview-status");
  const refresh = async (token: string, state = "idle") => {
    card.hass = { ...card.hass!, states: { ...card.hass!.states, [front]: camera(front, token, state) } };
    await flush();
  };
  return { card, root, input, poster, status, refresh };
}

function load(image: HTMLImageElement, decode?: () => Promise<void>, width = 900, height = 1200) {
  Object.defineProperties(image, {
    naturalWidth: { value: width }, naturalHeight: { value: height }, decode: { value: decode },
  });
  image.dispatchEvent(new Event("load"));
}

it("uses translated feedback when native HA elements have not been loaded", async () => {
  const lookup = customElements.get.bind(customElements);
  vi.spyOn(customElements, "get").mockImplementation(tag =>
    ["ha-spinner", "ha-camera-placeholder"].includes(tag) ? undefined : lookup(tag));
  const { poster, status } = await mount();
  expect(status()?.textContent).toMatch(/loading/i);
  poster()!.dispatchEvent(new Event("error"));
  await flush();
  expect(status()?.textContent).toContain("Camera preview unavailable");
});

describe.each([true, false])("dashboard preview, inline=%s", inline => {
  beforeEach(() => {
    for (const tag of ["ha-spinner", "ha-camera-placeholder"]) {
      if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {});
    }
  });

  it("holds the current image and dimensions until the latest replacement decodes", async () => {
    const { card, root, poster, status, refresh } = await mount(inline, { aspect_ratio: "auto" });
    expect(status()?.querySelector('ha-spinner[size="small"]')).toBeTruthy();
    expect(root.querySelector(".suspended-state")).toBeNull();
    const first = poster()!;
    load(first);
    card.hass = { ...card.hass!, states: { ...card.hass!.states } };
    await flush();
    expect(status()).toBeNull();
    expect(first.style.visibility).toBe("visible");
    const ratio = () => card.shadowRoot!.querySelector<HTMLElement>(".inline-shell,.preview")!
      .style.getPropertyValue("--ring-view-aspect-ratio");
    expect(ratio()).toBe("0.75");
    await refresh("a");
    expect(images).toHaveLength(1);
    await refresh("b");
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    load(images.at(-1)!, () => pending, 100, 100);
    expect(poster()).toBe(first);
    expect(status()).toBeNull();
    expect(ratio()).toBe("0.75");
    await refresh("c");
    finish();
    await flush();
    expect(poster()).toBe(first);
    expect(ratio()).toBe("0.75");
    const final = images.at(-1)!;
    expect(final.getAttribute("src")).toContain("token=c");
    load(final, async () => undefined, 1600, 900);
    await flush();
    expect(poster()).toBe(final);
    expect(first.isConnected).toBe(false);
    expect(Number(ratio())).toBeCloseTo(16 / 9);
    expect(TestCameraStream.active).toBe(0);
  });

  it("drops stale stills on errors, handles decode failures and recovers on a new URL", async () => {
    const { poster, status, refresh } = await mount(inline);
    load(poster()!);
    await refresh("b");
    images.at(-1)!.dispatchEvent(new Event("error"));
    await flush();
    expect(poster()).toBeNull();
    expect(status()?.querySelector("ha-camera-placeholder")).toBeTruthy();
    await refresh("b");
    expect(images).toHaveLength(2);
    await refresh("c");
    load(poster()!, async () => { throw new Error("invalid image"); });
    await flush();
    expect(status()?.querySelector("ha-camera-placeholder")).toBeTruthy();
    await refresh("d");
    load(poster()!);
    await flush();
    expect(status()).toBeNull();
    expect(poster()?.style.visibility).toBe("visible");
  });

  it("never carries an image between cameras, devices, accounts or HA connections, even for an identical URL", async () => {
    const { card, input, poster, status } = await mount(inline);
    load(poster()!);
    await flush();
    const changes = [
      () => card.setConfig({ ...input, entity: other }),
      () => card.hass = { ...card.hass!, entities: { [other]: { entity_id: other, device_id: "new" } } },
      () => card.hass = { ...card.hass!, user: { id: "guest", is_admin: false } },
      () => card.hass = { ...card.hass!, connection: { subscribeMessage: async () => () => undefined } },
    ];
    for (const change of changes) {
      const previous = poster()!;
      change();
      await flush();
      expect(previous.isConnected).toBe(false);
      expect(status()?.querySelector("ha-spinner")).toBeTruthy();
      expect(poster()?.style.visibility).toBe("hidden");
      load(poster()!);
      await flush();
    }
  });

  it("discards inaccessible stills and recovers even when the picture URL is reused", async () => {
    const { card, poster, refresh } = await mount(inline);
    load(poster()!);
    await refresh("a", "unavailable");
    expect(poster()).toBeNull();
    await refresh("a");
    load(poster()!);
    const connection = { connected: false, subscribeMessage: async () => () => undefined };
    card.hass = { ...card.hass!, connection };
    await flush();
    expect(poster()).toBeNull();
    connection.connected = true;
    card.hass = { ...card.hass!, states: { ...card.hass!.states } };
    await flush();
    expect(poster()?.style.visibility).toBe("hidden");
  });

  it("removes the preview when HA is cleared and restores it on reassignment", async () => {
    const { card, poster } = await mount(inline);
    const hass = card.hass;
    const original = poster()!;
    load(original);
    await flush();
    card.hass = undefined;
    await flush();
    expect(original.isConnected).toBe(false);
    expect(card.shadowRoot!.querySelector("ha-card")).toBeNull();
    card.hass = hass;
    await flush();
    const view = card.shadowRoot!.querySelector("ring-view-dialog")?.shadowRoot ?? card.shadowRoot!;
    expect(view.querySelector(".preview-status ha-spinner")).toBeTruthy();
    expect(view.querySelector("img.poster")).not.toBe(original);
  });

  it("bounds a stalled request, ignores late events and cancels work on detach", async () => {
    const { card, poster, status, refresh } = await mount(inline);
    const stalled = poster()!;
    await vi.advanceTimersByTimeAsync(10_001);
    load(stalled);
    await flush();
    expect(status()?.querySelector("ha-camera-placeholder")).toBeTruthy();
    await refresh("b");
    const interrupted = poster()!;
    card.remove();
    expect(interrupted.hasAttribute("src")).toBe(false);
    await flush();
    document.body.append(card);
    await flush();
    expect(poster()).not.toBe(interrupted);
    load(poster()!);
    await flush();
    const ready = poster();
    card.remove();
    await flush();
    document.body.append(card);
    await flush();
    expect(poster()).toBe(ready);
    expect(status()).toBeNull();
  });
});

it("does not overlay a preview spinner or error on live playback", async () => {
  const { root, status, poster } = await mount();
  root.querySelector<HTMLButtonElement>(".initial-start-surface")!.click();
  await flush();
  expect(TestCameraStream.active).toBe(1);
  expect(status()).toBeNull();
  poster()!.dispatchEvent(new Event("error"));
  await flush();
  expect(status()).toBeNull();
  expect(TestCameraStream.active).toBe(1);
});

it("ignores a delayed signing response for the previous user", async () => {
  let sign!: (path: { path: string }) => void;
  const delayed = new Promise<{ path: string }>(resolve => { sign = resolve; });
  const callWS = vi.fn().mockReturnValueOnce(delayed).mockResolvedValue({ path: "/proxy?authSig=guest" });
  const { card, poster } = await mount(false, {}, {
    callWS, user: { id: "original", is_admin: true },
    connection: { subscribeMessage: async () => () => undefined },
  });
  const initial = poster()!;
  load(initial);
  card.hass = { ...card.hass!, user: { id: "guest", is_admin: false } };
  await flush();
  expect(poster()).not.toBe(initial);
  expect(poster()?.src).toContain("authSig=guest");
  sign({ path: "/proxy?authSig=original" });
  await flush();
  expect(poster()?.src).toContain("authSig=guest");
  expect(images.some(img => img.src.includes("authSig=original"))).toBe(false);
});

it("refreshes an older inline still on return without hiding it or opening a stream", async () => {
  const { card, poster, status } = await mount();
  const dialog = card.shadowRoot!.querySelector("ring-view-dialog")!;
  const first = poster()!;
  load(first);
  await flush();
  dialog.setInlineVisible(false);
  await vi.advanceTimersByTimeAsync(15_000);
  expect(images).toHaveLength(1);
  dialog.setInlineVisible(true);
  await flush();
  expect(poster()).toBe(first);
  expect(status()).toBeNull();
  expect(images).toHaveLength(2);
  load(images[1]!);
  await flush();
  expect(poster()).toBe(images[1]);
  expect(TestCameraStream.active).toBe(0);
});

it("refreshes the last recording even if its camera token stays the same", async () => {
  const recording = (event: string) => ({
    ...camera(other), attributes: { entity_picture: "/still.jpg", last_video_id: event, supported_features: 0 },
  });
  const { card, poster, status } = await mount(true, {
    recording_entity: other, live_entity: front,
    dashboard_behavior: "interactive", dashboard_start: "on_demand", preview_source: "last_recording",
  }, { states: { [other]: recording("one"), [front]: camera(front) } });
  const first = poster()!;
  expect(first.src).toContain("last_video_id%3Aone");
  load(first);
  await flush();
  card.hass = { ...card.hass!, states: { ...card.hass!.states, [other]: recording("two") } };
  await flush();
  expect(poster()).toBe(first);
  expect(status()).toBeNull();
  const next = images.at(-1)!;
  expect(next.src).toContain("last_video_id%3Atwo");
  load(next);
  await flush();
  expect(poster()).toBe(next);
  expect(TestCameraStream.active).toBe(0);
});
