import { afterEach, describe, expect, it, vi } from "vitest";
import "../../src/index";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type { HomeAssistant, RingViewConfig } from "../../src/types";

import { toolbarOverflow } from "../../src/dashboard-controls";

describe("toolbar overflow", () => {
  it("only groups actions when it saves space", () => {
    expect(toolbarOverflow(280, true, 1)).toBeUndefined();
    expect(toolbarOverflow(429, true, 2)).toBe("all");
    expect(toolbarOverflow(430, true, 2)).toBeUndefined();
    expect(toolbarOverflow(430, true, 3)).toBe("extras");
    expect(toolbarOverflow(529, true, 3)).toBe("extras");
    expect(toolbarOverflow(530, true, 3)).toBeUndefined();
  });

  it("uses the extra space when there is no switcher", () => {
    expect(toolbarOverflow(289, false, 3)).toBe("all");
    expect(toolbarOverflow(290, false, 3)).toBe("extras");
    expect(toolbarOverflow(340, false, 3)).toBeUndefined();
  });
});

const sources = { live_entity: "camera.live", recording_entity: "camera.clip" };
const toolbar = { ...sources, dashboard_controls: true, dashboard_control_layout: "toolbar" } as const;
const hass: HomeAssistant = {
  states: {
    "camera.live": { entity_id: "camera.live", state: "idle", attributes: { supported_features: 2 } },
    "camera.clip": { entity_id: "camera.clip", state: "idle", attributes: { video_url: "/video.mp4" } },
    "sensor.age": { entity_id: "sensor.age", state: new Date().toISOString(), attributes: { device_class: "timestamp" } },
  },
  hassUrl: (path = "") => path,
  callWS: async () => ({}) as never,
};

async function inline(options: Partial<RingViewConfig> = {}, ringing = false) {
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = hass;
  document.body.append(dialog);
  dialog.showInline({
    config: normalizeConfig({ ...toolbar, ...options }, true),
    mode: options.recording_entity === "" ? "live" : "last_recording",
    start: "on_demand",
    ringingUntil: ringing ? Date.now() + 10000 : undefined,
  });
  await dialog.updateComplete;
  return { dialog, root: dialog.shadowRoot! };
}

afterEach(() => document.body.replaceChildren());

describe("dashboard toolbar", () => {
  it("never labels an on-demand poster as live, including with the title hidden", async () => {
    const { root } = await inline({ recording_entity: "", last_activity_entity: "sensor.age" });
    expect(root.querySelector(".viewer-header")).toBeTruthy();
    expect(root.querySelector("h2, ring-view-activity-time, .toolbar-status, .media-badge")).toBeNull();
  });

  it("moves only the header, shows age without a name and expands in the selected mode", async () => {
    const { dialog, root } = await inline({
      last_activity_entity: "sensor.age", show_pip_button: false, show_snapshot_button: true,
      door_entity: "lock.front", door_control_location: "dashboard_only", door_control_visibility: "all_views",
    });
    const header = root.querySelector(".viewer-header")!;
    expect(header.nextElementSibling?.className).toBe("body");
    expect(header.querySelector("ring-view-activity-time")).toBeTruthy();
    expect(root.querySelector(".header, h2, .snapshot-camera, .pip-action, .close")).toBeNull();
    expect(root.querySelector(".media-frame")?.getAttribute("aria-labelledby")).toBe("ring-view-tab-recording");
    header.querySelector<HTMLButtonElement>(".live")!.click();
    await dialog.updateComplete;
    expect(header.querySelector("ring-view-activity-time")).toBeNull();
    expect(header.querySelector(".snapshot-camera.chrome-action")).toBeTruthy();
    expect(root.querySelector(".body .door-action")).toBeTruthy();
    expect(root.querySelector(".media-frame")?.getAttribute("aria-labelledby")).toBe("ring-view-tab-live");
    const expand = vi.fn();
    dialog.addEventListener("ring-view-expand", expand);
    header.querySelector<HTMLButtonElement>(".expand")!.click();
    expect(expand).toHaveBeenCalledOnce();
    expect(expand.mock.calls[0]![0].detail.mode).toBe("live");
  });

  it.each(["toolbar", "bottom"] as const)("keeps the bell and snapshot trigger in %s and the menu in the body", async layout => {
    const { dialog, root } = await inline({
      dashboard_control_layout: layout, recording_entity: "", show_snapshot_button: true, show_name: true, name: "Front gate",
    }, true);
    const header = root.querySelector(".viewer-header")!;
    expect(layout === "bottom" ? header.previousElementSibling : header.nextElementSibling).toBe(root.querySelector(".body"));
    expect(root.querySelectorAll("header")).toHaveLength(1);
    expect(root.querySelector(".viewer-header .ring-indicator")).toBeTruthy();
    expect(root.querySelector(".viewer-header h2")?.textContent).toBe("Front gate");
    expect(root.querySelector(".mode-switch")).toBeNull();
    const button = root.querySelector<HTMLButtonElement>(".snapshot-camera")!;
    button.click();
    await dialog.updateComplete;
    expect(root.querySelector(".body #viewer-menu:not([hidden])")).toBeTruthy();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await dialog.updateComplete;
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("leaves still-only cameras on the image path even with the toolbar requested", async () => {
    const card = document.createElement("ring-view");
    card.hass = hass;
    card.setConfig({
      entity: "camera.clip", recording_entity: false, live_entity: false, snapshot_entity: "camera.clip",
      dashboard_controls: true, dashboard_control_layout: "toolbar",
    });
    document.body.append(card);
    await card.updateComplete;
    expect(card.shadowRoot!.querySelector(".preview")).toBeTruthy();
    expect(card.shadowRoot!.querySelector("[data-toolbar], ring-view-dialog")).toBeNull();
  });

  it("keeps the dashboard design out of expanded playback", async () => {
    const dialog = document.createElement("ring-view-dialog");
    dialog.hass = hass;
    document.body.append(dialog);
    dialog.showDialog({ config: normalizeConfig(toolbar), mode: "last_recording" });
    await dialog.updateComplete;
    expect(dialog.shadowRoot!.querySelector(".viewer-header .close")).toBeTruthy();
    expect(dialog.shadowRoot!.querySelector(".expand, .dashboard-toolbar")).toBeNull();
  });

  it.each([
    { dashboard_controls: false, dashboard_control_layout: "bottom" as const },
    { dashboard_controls: false }, { dashboard_control_layout: "overlay" as const },
    { dashboard_control_layout: undefined },
  ])("does not reserve header space for %j", async options => {
    const { root } = await inline({ show_name: true, ...options });
    expect(root.querySelector(".viewer-header")).toBeNull();
    expect(root.querySelector(".body .header h2")).toBeTruthy();
    expect(!!root.querySelector(".expand")).toBe(options.dashboard_controls !== false);
  });

  it.each(["toolbar", "bottom"] as const)("previews %s safely, preserves the grid and removes it when disabled", async layout => {
    const card = document.createElement("ring-view");
    card.hass = hass;
    card.preview = true;
    card.setConfig({ ...toolbar, dashboard_control_layout: layout, grid_options: { rows: 4 } });
    document.body.append(card);
    await card.updateComplete;
    const root = card.shadowRoot!;
    expect(root.querySelector(".preview")?.getAttribute("data-toolbar")).toBe(layout === "bottom" ? "bottom" : "top");
    expect(card.getGridOptions().rows).toBe(4);
    expect(card.getCardSize()).toBe(4);
    const preview = root.querySelector("ring-view-preview-controls")!;
    expect(preview.shadowRoot!.querySelector(".viewer-header .expand")).toBeTruthy();
    expect(preview.shadowRoot!.querySelector(layout === "bottom" ? ".body + .viewer-header" : ".viewer-header + .body")).toBeTruthy();
    expect(root.querySelector("ring-view-dialog, video")).toBeNull();
    card.setConfig({ ...toolbar, dashboard_control_layout: layout, dashboard_controls: false });
    await card.updateComplete;
    expect(root.querySelector("[data-toolbar], ring-view-preview-controls")).toBeNull();
    expect(card.getCardSize()).toBe(3);
  });
});
