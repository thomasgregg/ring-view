import { readFileSync } from "node:fs";
import english from "../../src/translations/en.json";
import { describe, expect, it } from "vitest";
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
      Object.keys(defaults).map(key => "`" + key + "`").sort(),
    );
    for (const [option, location, value, accepted] of rows) {
      const key = option!.slice(1, -1) as keyof typeof defaults;
      const actual = defaults[key];
      const expected = key in required ? "Required"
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
    expect(() => validateConfig({ ...base, dashboard_tap_action: "toggle" } as never))
      .toThrow(/dashboard_tap_action/);
    expect(normalizeConfig({ ...base, dashboard_behavior: "interactive",
      preview_source: "snapshot" })).toMatchObject({
        dashboard_controls: true, dashboard_tap_action: "play", preview_source: "default",
      });
  });

  it("applies the focused defaults to a minimal config", () => {
    const config = normalizeConfig({
      recording_entity: "camera.latest_recording",
      live_entity: "camera.live_view",
    });

    expect(config).toMatchObject({
      type: "custom:ring-view",
      default_mode: "last_recording",
      recording_selection: "newest",
      remember_last_mode: false,
      autoplay_recording: true,
      recording_muted: false,
      live_muted: false,
      two_way_audio: false,
      door_action: "unlock",
      door_control_visibility: "live_only",
      door_control_location: "dashboard_and_viewer",
      door_hold_to_activate: true,
      dashboard_controls: false,
      dashboard_tap_action: "fullscreen",
      dashboard_start: "on_demand",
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
      dashboard_start: "live",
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
