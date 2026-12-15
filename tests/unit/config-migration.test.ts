import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { compactConfig, needsInlineViewer, normalizeConfig } from "../../src/config";
import { loadMode, saveMode, storageKey } from "../../src/utilities/mode-storage";

const base = { recording_entity: "camera.front_recording", live_entity: "camera.front_live" };
const legacy = ["default_mode", "remember_last_mode", "autoplay_recording", "dashboard_behavior", "dashboard_start"];
const modes = ["last_recording", "live"] as const;
const bools = [false, true];

describe("legacy card migration", () => {
  it("preserves the old dashboard, preview, opening tab and fullscreen autoplay across 360 combinations", () => {
    let count = 0;
    for (const dashboard_behavior of [undefined, "open_viewer", "interactive"] as const)
    for (const dashboard_start of ["on_demand", ...modes] as const)
    for (const default_mode of modes)
    for (const remember_last_mode of bools)
    for (const autoplay_recording of bools)
    for (const preview_source of [...modes, "snapshot", "default", "newest"] as const) {
      const input = { ...base, dashboard_behavior, dashboard_start, default_mode,
        remember_last_mode, autoplay_recording, preview_source, snapshot_entity: "camera.still" };
      const inline = dashboard_behavior === "interactive";
      const forced = inline && dashboard_start !== "on_demand" ? dashboard_start : undefined;
      const before = normalizeConfig(input);
      const yaml = compactConfig(before);
      const after = normalizeConfig(yaml);
      expect(Object.keys(yaml).filter(key => legacy.includes(key))).toEqual([]);
      expect(after).toEqual(before);
      expect(compactConfig(after)).toEqual(yaml);
      expect(needsInlineViewer(after)).toBe(inline);
      expect(after).toMatchObject({
        dashboard_controls: inline,
        dashboard_tap_action: inline ? "play" : "fullscreen",
        dashboard_autoplay: !!forced,
        fullscreen_autoplay_recording: autoplay_recording,
        preview_source: inline ? "default" : preview_source,
      });
      const key = storageKey(after);
      try {
        for (const saved of [undefined, ...modes] as const) {
          if (saved) localStorage.setItem(key, saved);
          else localStorage.removeItem(key);
          expect(loadMode(after)).toBe(forced ?? (remember_last_mode && saved ? saved : default_mode));
        }
      } finally {
        localStorage.removeItem(key);
      }
      count++;
    }
    expect(count).toBe(360);
  });

  it("keeps all 24 independent dashboard combinations stable after a save", () => {
    for (const dashboard_controls of bools)
    for (const dashboard_tap_action of ["play", "fullscreen"] as const)
    for (const opening_view of [...modes, "last_used"] as const)
    for (const dashboard_autoplay of bools) {
      const config = normalizeConfig({ ...base, dashboard_controls, dashboard_tap_action, opening_view, dashboard_autoplay });
      expect(normalizeConfig(compactConfig(config))).toEqual(config);
    }
  });

  it("preserves remembered Live fallback on new browsers and when storage is disabled", () => {
    const config = normalizeConfig(compactConfig(normalizeConfig({ ...base, default_mode: "live", remember_last_mode: true })));
    const key = storageKey(config);
    const get = vi.spyOn(window.localStorage, "getItem");
    try {
      localStorage.setItem(key, "invalid");
      expect(loadMode(config)).toBe("live");
      saveMode(config, "last_recording");
      expect(loadMode(config)).toBe("last_recording");
      get.mockImplementation(() => { throw new Error("disabled"); });
      expect(loadMode(config)).toBe("live");
    } finally {
      get.mockRestore();
      localStorage.removeItem(key);
    }
  });

  it("keeps old lock placement and explicit opt-outs without enabling door controls on the dashboard", () => {
    const card = { ...base, door_entity: "lock.front", dashboard_behavior: "interactive",
      door_hold_to_activate: false, show_pip_button: false, dashboard_live_muted: false } as const;
    expect(compactConfig(normalizeConfig(card))).toMatchObject({
      door_control_location: "viewer_only", door_hold_to_activate: false,
      show_pip_button: false, dashboard_live_muted: false,
    });
    for (const door_control_location of ["dashboard_and_viewer", "dashboard_only", "viewer_only"] as const) {
      const config = normalizeConfig({ ...card, door_control_location });
      expect(normalizeConfig(compactConfig(config)).door_control_location).toBe(door_control_location);
    }
  });

  it("preserves manual Ring-MQTT sources and non-default values when migrating", () => {
    const sources = {
      recording_entity: "select.front_events", recording_selection: "selected", live_entity: "camera.ring_live",
      last_activity_entity: "binary_sensor.motion", snapshot_entity: "camera.snapshot",
      preview_source: "snapshot", preview_fallback: "snapshot", doorbell_entity: "binary_sensor.ding",
    } as const;
    const before = normalizeConfig({ ...sources, dashboard_behavior: "open_viewer", default_mode: "live",
      remember_last_mode: true, autoplay_recording: false, dashboard_start: "live" });
    const output = compactConfig(before);
    expect(output).toEqual({ type: "custom:ring-view", ...sources,
      opening_view: "last_used_or_live", fullscreen_autoplay_recording: false });
    expect(normalizeConfig(output)).toEqual(before);
  });

  it("ignores an inactive Live start even after a partial edit of open_viewer", () => {
    for (const edit of [{ dashboard_controls: false }, { dashboard_tap_action: "play" }] as const) {
      const config = normalizeConfig({ ...base, ...edit, dashboard_behavior: "open_viewer", dashboard_start: "live" });
      expect(config.dashboard_autoplay).toBe(false);
      expect(compactConfig(config)).not.toHaveProperty("dashboard_autoplay");
    }
  });

  it.each([
    { dashboard_controls: true }, { dashboard_tap_action: "play" },
    { opening_view: "live" }, { dashboard_autoplay: true },
  ] as const)("ignores dormant legacy starts alongside %j", modern => {
    const expected = normalizeConfig({ ...base, ...modern });
    for (const dashboard_start of modes) {
      const mixed = normalizeConfig({ ...base, ...modern, dashboard_start });
      expect(mixed).toEqual(expected);
      expect(normalizeConfig(compactConfig(mixed))).toEqual(expected);
    }
  });

  it("documents single-camera setup without retired provider choices", () => {
    const readme = readFileSync("README.md", "utf8");
    const docs = readFileSync("docs/configuration.md", "utf8");
    expect(readme).not.toContain("requires both fields");
    expect(docs).not.toContain("under **Recordings**");
    expect(docs).not.toContain("for **Snapshot image**");
    expect(readFileSync("examples/card.yaml", "utf8")).toMatch(/^entity: camera\./m);
  });

  it("keeps retired keys out of published examples and the demo card", () => {
    const files = ["README.md", "examples/card.yaml", "docs/configuration.md", "demo/demo.ts"];
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(new RegExp("^\\s*(" + legacy.join("|") + "):", "m"));
    }
  });
});
