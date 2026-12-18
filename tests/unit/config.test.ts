import { readFileSync } from "node:fs";
import english from "../../src/translations/en.json";
import { describe, expect, it } from "vitest";
import { sourceKeys } from "../../src/utilities/camera-resolver";
import { normalizeConfig, validateConfig } from "../../src/config";

describe("configuration", () => {
  it("documents every normalized option once with its actual default and editor label", () => {
    const required = { recording_entity: "camera.recording", live_entity: "camera.live" };
    const defaults = normalizeConfig(required);
    const reference = readFileSync("docs/configuration.md", "utf8")
      .split("### Layout options")[0]!;
    const rows = reference.split("\n").filter(line => line.startsWith("| `"))
      .map(line => line.split("|").slice(1, -1).map(cell => cell.trim()));
    expect(rows.map(row => row[0]).sort()).toEqual(
      [...Object.keys(defaults), "entity"].map(key => "`" + key + "`").sort(),
    );
    for (const [option, location, value, accepted] of rows) {
      if (option === "`entity`") {
        expect(location).toBe(english["common.camera"]);
        expect(value).toBe("Required for new cards");
        continue;
      }
      const key = option!.slice(1, -1) as Exclude<keyof typeof defaults, "entity" | "snapshotDisabled" | "activityDisabled" | "recordingDisabled">;
      const actual = defaults[key];
      const source = sourceKeys.some(name => name === key);
      if (source) expect(accepted, key).toContain("`false`");
      const expected = source ? "Automatic"
        : actual === undefined ? "Not set" : "`" + actual + "`";
      expect(value, key).toBe(expected);
      if (key !== "type" && key !== "grid_options") {
        expect(location, key).toContain(english[`editor.${key}`]);
      }
      if (typeof actual === "boolean") expect(accepted, key).toBe("`true`, `false`");
    }
  });

  it("rejects malformed control and tap settings and migrates legacy preferences", () => {
    const base = { recording_entity: "camera.recording", live_entity: "camera.live" };
    expect(() => validateConfig({ ...base, dashboard_controls: "false" } as never))
      .toThrow(/dashboard_controls/);
    expect(normalizeConfig({ ...base, dashboard_controls: true, dashboard_control_layout: "bottom" })
      .dashboard_control_layout).toBe("bottom");
    expect(() => validateConfig({ ...base, dashboard_control_layout: "side" } as never))
      .toThrow(/dashboard_control_layout/);
    expect(() => validateConfig({ ...base, dashboard_tap_action: "toggle" } as never))
      .toThrow(/dashboard_tap_action/);
    expect(normalizeConfig({ ...base, dashboard_behavior: "interactive",
      preview_source: "snapshot" })).toMatchObject({
        dashboard_controls: true, dashboard_tap_action: "play", preview_source: "default",
      });
  });

  it.each([
    [{ default_mode: "live" }, "live", false, true],
    [{ remember_last_mode: true, autoplay_recording: false }, "last_used", false, false],
    [{ remember_last_mode: true, dashboard_start: "live" }, "last_used", false, true],
    [{ dashboard_behavior: "interactive", remember_last_mode: true, dashboard_start: "live" }, "live", true, true],
    [{ dashboard_behavior: "interactive", default_mode: "live", dashboard_start: "last_recording" }, "last_recording", true, true],
    [{ default_mode: "live", remember_last_mode: true }, "last_used_or_live", false, true],
    [{ default_mode: "live", dashboard_start: "last_recording" }, "live", false, true],
    [{ dashboard_behavior: "open_viewer", dashboard_start: "live" }, "last_recording", false, true],
    [{ opening_view: "last_used", dashboard_start: "live", autoplay_recording: true,
      fullscreen_autoplay_recording: false }, "last_used", false, false],
    [{ opening_view: "last_recording", dashboard_autoplay: false, default_mode: "live",
      remember_last_mode: true, dashboard_start: "live" }, "last_recording", false, true],
  ] as const)("resolves playback preferences %j", (input, view, dashboard, fullscreen) => {
    const normalized = normalizeConfig({ recording_entity: "camera.recording", live_entity: "camera.live", ...input });
    expect(normalized).toMatchObject({
      opening_view: view, dashboard_autoplay: dashboard, fullscreen_autoplay_recording: fullscreen,
    });
    expect(normalizeConfig(normalized)).toEqual(normalized);
  });

  it.each([["opening_view", "unknown"], ["dashboard_autoplay", "false"], ["fullscreen_autoplay_recording", 1]])
    ("rejects invalid %s values", (key, value) => {
      expect(() => normalizeConfig({
        recording_entity: "camera.recording", live_entity: "camera.live", [String(key)]: value,
      })).toThrow(String(key));
    });

  it("applies the focused defaults to a minimal config", () => {
    const config = normalizeConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
    });

    expect(config).toMatchObject({
      type: "custom:ring-view",
      opening_view: "last_recording",
      recording_selection: "newest",
      dashboard_autoplay: false,
      fullscreen_autoplay_recording: true,
      recording_muted: false,
      live_muted: false,
      two_way_audio: false,
      door_action: "unlock",
      door_control_visibility: "live_only",
      door_control_location: "dashboard_and_viewer",
      door_hold_to_activate: true,
      dashboard_controls: false,
      dashboard_control_layout: "overlay",
      dashboard_tap_action: "fullscreen",
      dashboard_recording_muted: true,
      dashboard_live_muted: true,
      show_name: false,
      show_action_button_labels: true,
      show_pip_button: true,
      preview_source: "last_recording",
      preview_fallback: "last_recording",
      show_snapshot_button: false,
      snapshot_directory: "/media/ring-view",
      aspect_ratio: "auto",
      fit_mode: "contain",
    });
  });

  it.each(["two_way_audio", "show_name", "show_snapshot_button", "show_pip_button", "door_hold_to_activate",
    "live_muted", "recording_muted", "dashboard_live_muted", "dashboard_recording_muted", "show_action_button_labels"])(
    "rejects a quoted false for %s", key => {
      expect(() => validateConfig({ recording_entity: "camera.a", live_entity: "camera.b", [key]: "false" })).toThrow(key);
    });

  it.each(["camera.", "camera.bad name", "camera.a.b", "camera.a/"])("rejects malformed camera ID %s", id => {
    expect(() => validateConfig({ recording_entity: id, live_entity: "camera.b" })).toThrow();
    expect(() => validateConfig({ recording_entity: "camera.b", live_entity: id })).toThrow();
  });

  it("can opt into compact icon-only visitor actions", () => {
    expect(normalizeConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
      show_action_button_labels: false,
    }).show_action_button_labels).toBe(false);
  });

  it("rejects missing, non-camera, and invalid appearance values", () => {
    expect(() =>
      validateConfig({ recording_entity: "light.porch", live_entity: "camera.live" }),
    ).toThrow(/camera or select entity/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        recording_selection: "oldest",
      } as never),
    ).toThrow(/recording_selection/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        fit_mode: "fill",
      } as never),
    ).toThrow(/fit_mode/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        preview_source: "moving_picture",
      } as never),
    ).toThrow(/preview_source/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        doorbell_entity: "sensor.doorbell",
      }),
    ).toThrow(/doorbell_entity/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        snapshot_entity: "sensor.snapshot",
      }),
    ).toThrow(/camera entity/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        preview_fallback: "live",
      } as never),
    ).toThrow(/preview_fallback/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        door_entity: "button.front_door",
      }),
    ).toThrow(/door_entity/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        door_contact_entity: "sensor.front_door_contact",
      }),
    ).toThrow(/door_contact_entity/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        door_action: "lock",
      } as never),
    ).toThrow(/door_action/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        dashboard_behavior: "always_live",
      } as never),
    ).toThrow(/dashboard_behavior/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        dashboard_start: "viewer_default",
      } as never),
    ).toThrow(/dashboard_start/);
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        door_control_location: "invalid_location",
      } as never),
    ).toThrow(/door_control_location/);
  });

  it("accepts a Ring-MQTT Event Select as the recording source", () => {
    expect(
      normalizeConfig({
        recording_entity: "select.front_door_event_select",
        live_entity: "camera.live",
      }).recording_entity,
    ).toBe("select.front_door_event_select");
  });

  it.each(["event.front_door_ding", "binary_sensor.front_door_ding"])(
    "accepts %s as a doorbell entity",
    (doorbellEntity) => {
      expect(
        normalizeConfig({
          recording_entity: "camera.recording",
          live_entity: "camera.live",
          doorbell_entity: doorbellEntity,
        }).doorbell_entity,
      ).toBe(doorbellEntity);
    },
  );

  it("accepts the optional snapshot and freshest-preview settings", () => {
    expect(
      normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        snapshot_entity: "camera.snapshot",
        preview_source: "newest",
        preview_fallback: "snapshot",
      }),
    ).toMatchObject({
      snapshot_entity: "camera.snapshot",
      preview_source: "newest",
      preview_fallback: "snapshot",
    });
  });

  it("normalizes and validates manual snapshot storage", () => {
    expect(
      normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        show_snapshot_button: true,
        snapshot_directory: " /media/ring-view/ ",
      }),
    ).toMatchObject({
      show_snapshot_button: true,
      snapshot_directory: "/media/ring-view",
    });

    for (const snapshot_directory of [
      "",
      "media/ring-view",
      "/",
      "/media/../config",
      "/media/{{ camera }}",
    ]) {
      expect(() =>
        validateConfig({
          recording_entity: "camera.recording",
          live_entity: "camera.live",
          snapshot_directory,
        }),
      ).toThrow(/snapshot_directory/);
    }
  });

  it("normalizes an optional last activity timestamp entity", () => {
    expect(
      normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        last_activity_entity: "sensor.front_door_last_activity",
      }).last_activity_entity,
    ).toBe("sensor.front_door_last_activity");
    expect(
      normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        last_activity_entity: "",
      }).last_activity_entity,
    ).toBeUndefined();
    expect(() =>
      validateConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        last_activity_entity: "not-an-entity",
      }),
    ).toThrow(/last_activity_entity/);
  });

  it("preserves explicit grid sizing", () => {
    const config = normalizeConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      grid_options: { columns: 9, rows: 4 },
    });
    expect(config.grid_options).toEqual({ columns: 9, rows: 4 });
    expect(normalizeConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      grid_options: { rows: "auto" },
    }).grid_options).toEqual({ rows: "auto" });
  });

  it("normalizes the optional door-access settings", () => {
    expect(
      normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        door_entity: "lock.front_door",
        door_contact_entity: "binary_sensor.front_door_contact",
        door_action: "open",
        door_control_visibility: "all_views",
        door_hold_to_activate: false,
      }),
    ).toMatchObject({
      door_entity: "lock.front_door",
      door_contact_entity: "binary_sensor.front_door_contact",
      door_action: "open",
      door_control_visibility: "all_views",
      door_hold_to_activate: false,
    });
  });

  it("normalizes an explicitly enabled interactive dashboard", () => {
    expect(
      normalizeConfig({
        recording_entity: "camera.recording",
        live_entity: "camera.live",
        dashboard_behavior: "interactive",
        dashboard_start: "live",
        dashboard_recording_muted: false,
        dashboard_live_muted: false,
        door_control_location: "dashboard_and_viewer",
      }),
    ).toMatchObject({
      dashboard_controls: true,
      dashboard_tap_action: "play",
      opening_view: "live",
      dashboard_autoplay: true,
      dashboard_recording_muted: false,
      dashboard_live_muted: false,
      door_control_location: "dashboard_and_viewer",
    });
  });

  it("drops the removed nested configuration instead of preserving it", () => {
    const config = normalizeConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      preview: { source: "live", show_name: true },
      viewer: { live_muted: true },
      performance: { debug: true },
      show_mode_icon: true,
    } as never);
    expect(config).not.toHaveProperty("preview");
    expect(config).not.toHaveProperty("viewer");
    expect(config).not.toHaveProperty("performance");
    expect(config).not.toHaveProperty("show_mode_icon");
    expect(config.show_name).toBe(false);
    expect(config.live_muted).toBe(false);
  });
});
