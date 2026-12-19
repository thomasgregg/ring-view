import { afterEach, expect, it, vi } from "vitest";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import { resolveCard } from "../../src/utilities/camera-resolver";
import type { HomeAssistant } from "../../src/types";
import type { RecordingHistory } from "../../src/recording-history";
import { TestCameraStream } from "../setup";

const id = "camera.front";
const media = "media-source://reolink/movie";

function mount() {
  vi.useFakeTimers();
  TestCameraStream.autoLoad = false;
  const dialog = document.createElement("ring-view-dialog");
  const hass: HomeAssistant = {
    states: { [id]: { entity_id: id, state: "idle", attributes: { supported_features: 2 } } },
    entities: { [id]: { entity_id: id, platform: "reolink", device_id: "front", translation_key: "main" } },
    hassUrl: (path = "") => "https://ha.test" + path,
    callWS: async () => ({}) as never,
  };
  dialog.hass = hass;
  document.body.append(dialog);
  return { dialog, hass, root: dialog.shadowRoot! };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  TestCameraStream.autoLoad = true;
});

function failure(root: ShadowRoot, label: string) {
  expect(root.querySelectorAll("[role=alert]")).toHaveLength(1);
  expect(root.querySelector(".playback-error [role=alert]")?.textContent).toBe(label);
  expect(root.querySelector(".dashboard-status, .toolbar-status, .clip-status, ha-spinner")).toBeNull();
  expect(root.querySelector(".sr-only[aria-live]")?.textContent?.trim() ?? "").toBe("");
  const retry = root.querySelector<HTMLButtonElement>(".playback-error button.primary")!;
  expect(retry.querySelector("svg[aria-hidden=true]")).toBeTruthy();
  expect(retry.textContent?.trim()).toBe("Retry");
  return retry;
}

const layouts = ["overlay", "toolbar", "bottom", "expanded"] as const;
for (const mode of ["live", "last_recording"] as const) {
  it.each(layouts)(`shows one error and retries ${mode} (%s)`, async layout => {
    const { dialog, root, hass } = mount();
    hass.states["camera.recording"] = {
      entity_id: "camera.recording", state: "idle", attributes: { video_url: "https://ha.test/movie.mp4" },
    };
    const config = normalizeConfig({ live_entity: id, recording_entity: "camera.recording", dashboard_controls: true,
      dashboard_control_layout: layout === "expanded" ? "overlay" : layout });
    if (layout === "expanded") dialog.showDialog({ mode, config });
    else {
      dialog.showInline({ mode, start: mode, config });
      dialog.setInlineVisible(true);
    }
    await vi.advanceTimersByTimeAsync(120_000);
    expect(root.querySelectorAll(".playback-error button")).toHaveLength(layout === "expanded" ? 2 : 1);
    failure(root, mode === "live" ? "Disconnected" : "Recording unavailable").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(root.querySelector(".playback-error")).toBeNull();
    expect(root.querySelector(mode === "live" ? "ring-view-native-camera-adapter" : "video.video-fallback")).toBeTruthy();
  });
}

it.each(layouts)("keeps Retry independent of the configured door action (%s)", async layout => {
  const { dialog, root, hass } = mount();
  hass.callService = vi.fn();
  hass.language = "de";
  hass.states["lock.front"] = { entity_id: "lock.front", state: "locked", attributes: {} };
  const config = normalizeConfig({
    live_entity: id, recording_entity: "camera.recording", dashboard_controls: true,
    dashboard_control_layout: layout === "expanded" ? "overlay" : layout,
    door_entity: "lock.front", door_control_visibility: "all_views",
    door_control_location: "dashboard_and_viewer", door_hold_to_activate: false,
  });
  if (layout === "expanded") dialog.showDialog({ mode: "live", config });
  else {
    dialog.showInline({ mode: "live", start: "live", config });
    dialog.setInlineVisible(true);
  }
  await vi.advanceTimersByTimeAsync(120_000);
  expect(root.querySelector(".playback-error [role=alert]")?.textContent).toBe("Getrennt");
  expect(root.querySelector(".toolbar-status, .dashboard-status")).toBeNull();
  expect(root.querySelector<HTMLButtonElement>(".door-action")?.disabled).toBe(false);
  const retry = root.querySelector<HTMLButtonElement>(".playback-error button.primary")!;
  expect(retry.textContent?.trim()).toBe("Erneut versuchen");
  retry.focus();
  expect(root.activeElement).toBe(retry);
  retry.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.querySelector(".playback-error")).toBeNull();
  expect(root.querySelector("ring-view-native-camera-adapter")).toBeTruthy();
  expect(hass.callService).not.toHaveBeenCalled();
});

it.each([false, true])("retries the same history clip and returns to the list (native %s)", async native => {
  if (native) {
    for (const tag of ["ha-dialog", "ha-button", "ha-spinner"]) {
      if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {});
    }
  }
  const { dialog, hass, root } = mount();
  const attempts: unknown[] = [];
  hass.callWS = async message => {
    if (message.type === "media_source/browse_media") return { children: [
      { title: "Video", media_content_id: media, can_play: true, media_class: "movie" },
    ] } as never;
    if (message.type === "media_source/resolve_media") {
      attempts.push(message.media_content_id);
      if (attempts.length <= 2) throw new Error("Cannot start");
      return { url: "/movie.mp4", mime_type: "video/mp4" } as never;
    }
    return {} as never;
  };
  dialog.showDialog({ mode: "live", openHistory: true, config: resolveCard({ entity: id }, hass) });
  await vi.advanceTimersByTimeAsync(0);
  const history = root.querySelector<RecordingHistory>("ring-view-history")!;
  const list = history.shadowRoot!;
  const surface = native ? list.querySelector("ha-dialog") : root.querySelector(".history-dialog");
  expect(surface).toBeTruthy();
  list.querySelector<HTMLElement>(".item")!.click();
  await vi.advanceTimersByTimeAsync(0);
  const loading = root.querySelector(".clip-status")!;
  if (native) expect(loading.querySelector("ha-spinner")).toBeTruthy();
  else expect(loading.textContent?.trim()).toBe("Loading media");
  await vi.advanceTimersByTimeAsync(601);
  expect(list.activeElement).toBe(list.querySelector(".back"));
  const retry = failure(root, "Recording unavailable");
  expect(root.querySelectorAll(".playback-error button")).toHaveLength(1);
  retry.click();
  await vi.advanceTimersByTimeAsync(0);
  expect(attempts).toEqual([media, media, media]);
  expect(root.querySelector(".playback-error")).toBeNull();
  expect(root.querySelector("video.video-fallback")).toBeTruthy();
  history.back();
  await vi.advanceTimersByTimeAsync(0);
  expect(root.querySelector("video, .playback-error, .clip-status")).toBeNull();
  expect(list.querySelector(".item")?.textContent).toContain("Video");
  expect(native ? list.querySelector("ha-dialog") : root.querySelector(".history-dialog")).toBe(surface);
});
