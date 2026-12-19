import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/index";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { HomeAssistant } from "../../src/types";

const now = Date.UTC(2026, 11, 19, 12);
const timestamp = now - 120_000;
const flush = () => vi.advanceTimersByTimeAsync(0);

// Use identifiable output so a view formatting the same string itself cannot pass.
customElements.define("ha-relative-time", class extends HTMLElement {
  set datetime(date: Date) { this.textContent = String(date.getTime()); }
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each(["native", "fallback"])("shared camera age (%s)", (path) => {
  it.each(["activity", "recording"])("keeps the same %s timestamp across camera headers", async source => {
    if (path === "fallback") {
      const get = customElements.get.bind(customElements);
      vi.spyOn(customElements, "get").mockImplementation(name => name === "ha-relative-time" ? undefined : get(name));
    }
    const recording = source === "recording";
    const hass: HomeAssistant = {
      language: "en", locale: { language: "en-GB" },
      hassUrl: (url = "") => url,
      callWS: async message => ({ path: message.path + "?authSig=test" }) as never,
      states: {
        "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: { video_url: "/clip.mp4" } },
        "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
        "sensor.age": { entity_id: "sensor.age", state: new Date(timestamp).toISOString(), attributes: {} },
      },
      entities: recording ? {
        "camera.clip": { entity_id: "camera.clip", platform: "ring", device_id: "front" },
        "sensor.age": { entity_id: "sensor.age", platform: "ring", device_id: "front", translation_key: "last_recording" },
      } : {},
    };
    const settings = {
      recording_entity: "camera.clip", live_entity: "camera.live",
      last_activity_entity: recording ? undefined : "sensor.age",
    };
    const spoken = recording ? "Recorded 2 minutes ago" : "Last activity, 2 minutes ago";
    function check(root: ShadowRoot, view: string) {
      const ages = root.querySelectorAll("ring-view-activity-time");
      expect(ages, view).toHaveLength(1);
      const label = ages[0]!.shadowRoot!.querySelector("span")!;
      const native = label.querySelector("ha-relative-time");
      if (path === "native") expect(native?.getAttribute("format"), view).toBe("short");
      else expect(native, view).toBeNull();
      const text = path === "native" ? String(timestamp) : "2 min ago";
      expect(label.textContent, view).toBe(recording ? text : "Activity · " + text);
      expect(label.getAttribute("aria-label"), view).toBe(spoken);
      expect(label.title, view).toMatch(recording ? /^Recorded:/ : /^Last activity:/);
    }

    const card = document.createElement("ring-view");
    card.hass = hass;
    card.setConfig(settings);
    document.body.append(card);
    await flush();
    check(card.shadowRoot!, "passive dashboard");
    expect(card.shadowRoot!.querySelector(".preview")?.getAttribute("aria-label")).toContain(spoken);
    card.remove();

    for (const layout of ["overlay", "toolbar", "bottom", "expanded"] as const) {
      const dialog = document.createElement("ring-view-dialog");
      dialog.hass = hass;
      document.body.append(dialog);
      const config = normalizeConfig({ ...settings, dashboard_controls: true,
        dashboard_control_layout: layout === "expanded" ? "overlay" : layout });
      if (layout === "expanded") dialog.showDialog({ config, mode: "last_recording" });
      else dialog.showInline({ config, mode: "last_recording", start: "on_demand" });
      await flush();
      const root = dialog.shadowRoot!;
      root.querySelector("video.video-fallback")?.dispatchEvent(new Event("canplay"));
      await flush();
      check(root, layout);
      dialog.remove();
    }

    const editor = document.createElement("hui-dialog-edit-card");
    const preview = document.createElement("ring-view");
    preview.hass = hass;
    preview.preview = true;
    preview.setConfig({ ...settings, dashboard_controls: true });
    editor.attachShadow({ mode: "open" }).append(preview);
    document.body.append(editor);
    await flush();
    const controls = preview.shadowRoot!.querySelector("ring-view-preview-controls")!.shadowRoot!;
    controls.querySelector<HTMLElement>(".recording")!.click();
    await flush();
    check(controls, "editor dashboard");
    controls.querySelector<HTMLElement>(".expand")!.click();
    await flush();
    expect(controls.querySelector("dialog[open]")).toBeTruthy();
    check(controls, "editor fullscreen");
  });
});
