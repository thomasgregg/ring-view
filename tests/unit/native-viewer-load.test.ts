import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../../src/media/native-camera-adapter";
import { TestCameraStream } from "../setup";

class LazyCameraPlayer extends HTMLElement {
  readonly updateComplete = Promise.resolve();
  connectedCallback() {
    this.attachShadow({ mode: "open" }).append(document.createElement("ha-camera-stream"));
  }
  async toggleMicrophone() {}
}

beforeEach(() => {
  vi.useFakeTimers();
  TestCameraStream.autoLoad = false;
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function mount(load: () => void) {
  vi.stubGlobal("loadCardHelpers", async () => ({ importMoreInfoControl: load }));
  const adapter = document.createElement("ring-view-native-camera-adapter");
  adapter.expandedLive = true;
  adapter.muted = false;
  adapter.fitMode = "contain";
  adapter.stateObj = { entity_id: "camera.front", state: "idle", attributes: {} };
  document.body.append(adapter);
  return adapter;
}

it("bounds a missing module and never starts a stream after close", async () => {
  const closed = mount(() => {});
  const fallback = mount(() => {});
  await vi.advanceTimersByTimeAsync(10);
  expect(TestCameraStream.active).toBe(0);
  closed.remove();
  await vi.advanceTimersByTimeAsync(5000);
  expect(TestCameraStream.active).toBe(1);
  expect(fallback.shadowRoot!.querySelector("ha-camera-stream")).not.toBeNull();
});

it("waits for actual registration when HA starts an import and returns void", async () => {
  const adapter = mount(() => {
    window.setTimeout(() => customElements.define("ha-camera-player", LazyCameraPlayer), 200);
  });
  await vi.advanceTimersByTimeAsync(100);
  expect(TestCameraStream.active).toBe(0);
  await vi.advanceTimersByTimeAsync(150);
  expect(adapter.shadowRoot!.querySelector("ha-camera-player")).not.toBeNull();
  expect(adapter.shadowRoot!.querySelector("ha-camera-stream")).toBeNull();
  expect(TestCameraStream.active).toBe(1);
});
