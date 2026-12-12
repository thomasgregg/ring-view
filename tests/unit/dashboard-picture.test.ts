import { afterEach, expect, it, vi } from "vitest";
import "../../src/index";
import { DashboardPicture, dashboardPictureFor } from "../../src/media/dashboard-picture";
import { normalizeConfig } from "../../src/config";
import { InlineLive, floatingLiveFor } from "../../src/media/inline-live";
import { TestCameraStream } from "../setup";
import type { HomeAssistant } from "../../src/types";

const entity = { entity_id: "camera.live", state: "idle", attributes: {} };
const config = normalizeConfig({ recording_entity: "camera.clip", live_entity: entity.entity_id });
const flush = () => new Promise(resolve => setTimeout(resolve, 0));

function openPicture() {
  const popup = Object.assign(new EventTarget(), {
    document: document.implementation.createHTMLDocument(), close: vi.fn(), closed: false,
  });
  const source = document.createElement("video");
  source.muted = true;
  const onClose = vi.fn();
  const picture = new DashboardPicture(popup as unknown as Window, source, onClose);
  const connection = Object.assign(new EventTarget(), {connected: true});
  const handoff = () => picture.handoff(entity, connection as unknown as HomeAssistant["connection"], "Connecting");
  return { popup, picture, handoff, connection, onClose };
}

afterEach(() => {
  dashboardPictureFor(config)?.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("does not reconnect a camera removed from the current view", async () => {
  const { picture, handoff, onClose } = openPicture();
  expect(handoff()).toBe(false);
  picture.close();
  await flush();
  expect(onClose).toHaveBeenCalledOnce();
  expect(TestCameraStream.active).toBe(0);
});

it.each(["close", "connection loss", "pagehide", "timeout"])("cleans up detached playback on %s", async reason => {
  vi.useFakeTimers();
  vi.stubGlobal("MediaStream", class {});
  const { popup, handoff, connection, onClose } = openPicture();
  history.pushState({}, "", "/other");
  expect(handoff()).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(TestCameraStream.active).toBe(1);
  expect(dashboardPictureFor(config)).toBeDefined();
  expect(dashboardPictureFor({ ...config, live_entity: "camera.other" })).toBeUndefined();
  const adapter = document.querySelector("ring-view-native-camera-adapter")!;
  expect(adapter.inert).toBe(true);
  expect(adapter.nativeTalkback).toBe(false);
  expect(adapter.muted).toBe(true);
  if (reason === "close") popup.dispatchEvent(new Event("pagehide"));
  if (reason === "connection loss") connection.dispatchEvent(new Event("disconnected"));
  if (reason === "pagehide") window.dispatchEvent(new Event("pagehide"));
  if (reason === "timeout") await vi.advanceTimersByTimeAsync(30000);
  expect(TestCameraStream.active).toBe(0);
  expect(popup.close).toHaveBeenCalledOnce();
  expect(onClose).not.toHaveBeenCalled();
  expect(dashboardPictureFor(config)).toBeUndefined();
});

it("cancels the replacement if the window closes during navigation", async () => {
  const { handoff, popup } = openPicture();
  history.pushState({}, "", "/other");
  expect(handoff()).toBe(true);
  popup.dispatchEvent(new Event("pagehide"));
  await flush();
  expect(TestCameraStream.active).toBe(0);
  expect(popup.close).toHaveBeenCalledOnce();
});

it.each(["leavepictureinpicture", "disconnected", "pagehide", "emptied", "error"])(
  "releases the original native player after navigating away on %s", async reason => {
    const connection = Object.assign(new EventTarget(), {connected: true});
    const live = InlineLive.acquire(entity.entity_id, connection as unknown as HomeAssistant["connection"]);
    live.player.stateObj = entity;
    document.body.append(live.player);
    await flush();
    const video = document.createElement("video");
    Object.defineProperty(video, "srcObject", { value: {} });
    live.player.shadowRoot!.querySelector("ha-camera-stream")!.shadowRoot!.append(video);
    await flush();
    expect(live.park(video)).toBe(true);
    expect(floatingLiveFor(config)).toBe(live);
    expect(floatingLiveFor({ ...config, live_entity: "camera.other" })).toBeUndefined();
    expect(TestCameraStream.active).toBe(1);
    const target = reason === "disconnected" ? connection : reason === "pagehide" ? window : video;
    target.dispatchEvent(new Event(reason));
    expect(floatingLiveFor(config)).toBeUndefined();
    expect(TestCameraStream.active).toBe(0);
  },
);
