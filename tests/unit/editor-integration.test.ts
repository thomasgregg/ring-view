import { normalizeConfig } from "../../src/config";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "lit";
import "../../src/ring-view-editor";
import type { ConfigFormSchema, HomeAssistant, RingViewConfig } from "../../src/types";
import { availableIntegrations, cameraChoices, cameraSetup } from "../../src/utilities/camera-setup";

function household() {
  const hass: HomeAssistant = {
    language: "de", states: {}, entities: {}, devices: {},
    hassUrl: (path = "") => path, callWS: async () => ({}) as never,
  };
  const add = (entity_id: string, platform: string, device_id: string, stream = false) => {
    hass.entities![entity_id] = { entity_id, platform, device_id };
    hass.states[entity_id] = { entity_id, state: "idle", attributes: {
      supported_features: stream ? 2 : 0, friendly_name: "Entrance",
    } };
    return hass.states[entity_id]!;
  };
  const ring = () => {
    add("camera.clip", "ring", "r");
    add("camera.live", "ring", "r", true);
    hass.devices!.r = { name_by_user: "Haustür", connections: [["mac", "11:22:33:44:55:66"]] };
  };
  const mqtt = () => {
    add("camera.photo", "mqtt", "m");
    add("select.events", "mqtt", "m").attributes.recordingUrl = "https://example.test/a";
    hass.devices!.m = { name: "Haustür", identifiers: [["mqtt", "112233445566"]] };
  };
  return { hass, add, ring, mqtt };
}

const base = { recording_entity: "camera.clip", live_entity: "camera.live" };
const mount = async (hass: HomeAssistant, config: RingViewConfig = base) => {
  const editor = document.createElement("ring-view-editor");
  editor.hass = hass;
  editor.setConfig(config);
  const changes: RingViewConfig[] = [];
  editor.addEventListener("config-changed", event => {
    changes.push((event as CustomEvent).detail.config);
    editor.setConfig(changes.at(-1)!);
  });
  document.body.append(editor);
  await editor.updateComplete;
  const form = editor.shadowRoot!.querySelector("ha-form") as HTMLElement & {
    computeLabel: (s: ConfigFormSchema) => string;
    computeHelper: (s: ConfigFormSchema) => string | undefined;
    schema: ConfigFormSchema[]; data: RingViewConfig & { _integration?: string; _camera?: string };
  };
  const change = async (patch: Record<string, unknown>) => {
    form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...form.data, ...patch } } }));
    await editor.updateComplete;
  };
  const section = (name: string) => form.schema.find(item => item.name === name);
  return { editor, form, changes, change, section };
};

afterEach(() => document.querySelectorAll("ring-view-editor").forEach(editor => editor.remove()));

describe("native setup and integration detection", () => {
  it("uses a single native label for Ring despite unrelated MQTT devices and disabled selectors", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.cat", "mqtt", "other");
    hass.entities!["camera.cat"]!.original_name = "Snapshot";
    add("select.disabled", "mqtt", "x").attributes.eventId = "42";
    hass.entities!["select.disabled"]!.disabled_by = "user";
    add("camera.rtsp", "generic", "x", true);
    add("select.unrelated", "mqtt", "other").attributes.eventId = "42";
    const { section, changes } = await mount(hass);
    expect(section("_integration")).toEqual({ name: "_integration", type: "constant", value: "Ring" });
    expect(section("_camera")?.selector).toMatchObject({
      entity: { include_entities: ["camera.clip"] },
    });
    expect(section("sources")?.title).toBe("Erweiterte Kameraeinstellungen");
    expect(section("sources")?.schema?.map(item => item.name)).not.toContain("snapshot_entity");
    expect(changes).toHaveLength(0);
  });

  it("keeps manual editing available when registries are absent and updates as HA loads", async () => {
    const { hass, ring } = household();
    const { editor, changes, section } = await mount(hass);
    expect(section("_integration")).toBeUndefined();
    expect(section("_camera")).toBeUndefined();
    expect(section("sources")?.expanded).toBe(true);
    ring();
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(section("_integration")?.value).toBe("Ring");
    expect(changes).toHaveLength(0);
  });

  it("keeps a manually selected stream on that card only", async () => {
    const { hass, mqtt, add } = household();
    mqtt();
    add("camera.generic", "generic", "rtsp", true);
    const choices = cameraChoices(hass);
    expect(availableIntegrations(choices)).toEqual(["mqtt"]);
    expect(cameraSetup(hass, choices, "mqtt", "select.events")).toMatchObject({
      snapshot_entity: "camera.photo", live_entity: "",
    });
    const { section, change, changes } = await mount(hass, {
      recording_entity: "select.events", live_entity: "camera.generic", preview_fallback: "snapshot",
    });
    expect(section("_integration")?.value).toBe("Ring-MQTT");
    expect(section("dashboard")?.schema?.some(field => field.name === "preview_source")).toBe(false);
    await change({ show_name: true });
    expect(normalizeConfig(changes[0]!)).toMatchObject({ preview_fallback: "snapshot", preview_source: "last_recording" });
  });

  it("offers Ring-MQTT before pairing and only auto-selects one available matching stream", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.other", "reolink", "other", true);
    add("select.another", "mqtt", "another").attributes.recordingUrl = "https://example.test/b";
    const rtsp = add("camera.rtsp", "generic", "rtsp", true);
    hass.devices!.rtsp = { connections: [["mac", "11:22:33:44:55:66"]] };
    rtsp.state = "unavailable";
    expect(availableIntegrations(cameraChoices(hass))).toEqual(["ring", "mqtt", "mixed"]);
    rtsp.state = "streaming";
    hass.entities!["camera.rtsp"]!.disabled_by = "user";
    expect(availableIntegrations(cameraChoices(hass))).toEqual(["ring", "mqtt", "mixed"]);
    delete hass.entities!["camera.rtsp"]!.disabled_by;
    const { section, change, changes } = await mount(hass);
    await change({ _integration: "mqtt" });
    expect(section("_camera")?.selector).toEqual({ entity: { include_entities: ["camera.photo", "select.another"] } });
    expect(changes[0]).toMatchObject({ recording_entity: "select.events", live_entity: "camera.rtsp" });
    expect(changes[0]).not.toHaveProperty("_camera");
    add("camera.more", "generic", "m", true);
    expect(availableIntegrations(cameraChoices(hass))).toEqual(["ring", "mqtt", "mixed"]);
    expect(cameraSetup(hass, cameraChoices(hass), "mqtt", "select.events")?.live_entity).toBe("");
  });

  it("offers all three integrations with Ring Live and no RTSP and can switch directly to Mixed", async () => {
    const { hass, ring, mqtt } = household();
    ring();
    mqtt();
    const { editor, change, changes, form, section } = await mount(hass, { ...base, door_entity: "lock.front" });
    expect(section("_integration")?.selector).toMatchObject({ select: { mode: "box", options: [
      { value: "ring" }, { value: "mqtt" }, { value: "mixed" },
    ] } });
    await change({ _integration: "mqtt" });
    expect(form.data).toMatchObject({ _integration: "mqtt", _camera: "camera.photo",
      recording_entity: "select.events", live_entity: "" });
    const warning = editor.shadowRoot!.querySelector('ha-alert[alert-type="warning"]');
    expect(warning?.textContent).toContain("RTSP");
    expect(warning?.textContent).toContain("Gemischt");
    expect(changes).toHaveLength(0);
    await change({ _integration: "mixed" });
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      recording_entity: "select.events", live_entity: "camera.live",
      snapshot_entity: "camera.photo", door_entity: "lock.front",
    });
    expect(editor.shadowRoot!.textContent).not.toContain("RTSP");
  });

  it("can finish an incomplete setup when a stream is added without reopening the editor", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    const { editor, changes, change, section } = await mount(hass);
    await change({ _integration: "mqtt" });
    expect(section("sources")).toBeUndefined();
    expect(changes).toHaveLength(0);
    add("camera.rtsp", "generic", "m", true);
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(section("sources")?.expanded).toBe(true);
    expect(changes).toHaveLength(0);
    await change({ live_entity: "camera.rtsp" });
    expect(changes[0]).toMatchObject({
      recording_entity: "select.events", live_entity: "camera.rtsp", snapshot_entity: "camera.photo",
    });
    expect(editor.shadowRoot!.textContent).not.toContain("RTSP");
  });

  it("offers manual streams, rejects stills and stale selections and lets the user cancel", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    const other = add("camera.unpaired", "generic", "other", true);
    add("camera.offline", "generic", "offline", true).state = "unavailable";
    add("camera.disabled", "generic", "disabled", true);
    hass.entities!["camera.disabled"]!.disabled_by = "user";
    const { editor, change, changes, form, section } = await mount(hass, { ...base, name: "Entrance" });
    const confirm = () => editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])");
    await change({ _integration: "mqtt" });
    expect(section("sources")?.expanded).toBe(true);
    expect(section("sources")?.schema?.find(f => f.name === "live_entity")?.selector)
      .toEqual({ entity: { include_entities: ["camera.unpaired"] } });
    expect(editor.shadowRoot!.textContent).toContain("RTSP");
    for (const live_entity of ["camera.photo", "camera.live", "camera.offline", "camera.disabled"]) {
      await change({ live_entity });
      expect(confirm()).toBeNull();
      expect(changes).toHaveLength(0);
    }
    await change({ live_entity: "camera.unpaired" });
    expect(confirm()).not.toBeNull();
    expect(changes).toHaveLength(0);
    other.state = "unavailable";
    confirm()!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(0);
    expect(confirm()).toBeNull();
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button[appearance=plain]")!.click();
    await editor.updateComplete;
    expect(form.data).toMatchObject({ ...base, name: "Entrance", _integration: "ring" });
    expect(changes).toHaveLength(0);
    other.state = "idle";
    await change({ _integration: "mqtt" });
    await change({ live_entity: "camera.unpaired" });
    confirm()!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ recording_entity: "select.events", live_entity: "camera.unpaired" });
    expect(form.data._integration).toBe("mqtt");
  });

  it("does not advertise orphaned Ring-MQTT entities but keeps a configured source during an outage", () => {
    const { hass, ring, mqtt } = household();
    ring();
    mqtt();
    hass.states["select.events"]!.state = "unavailable";
    hass.states["camera.photo"]!.state = "unavailable";
    expect(availableIntegrations(cameraChoices(hass))).toEqual(["ring"]);
    const current = { recording_entity: "select.events", live_entity: "camera.live" };
    expect(cameraChoices(hass, current).mqtt).toEqual(["select.events"]);
  });

  it("uses the stream picture without a snapshot and never aliases two recording selectors", async () => {
    const { hass, mqtt, add } = household();
    mqtt();
    delete hass.states["camera.photo"];
    add("camera.stream", "generic", "m", true);
    const { form, editor } = await mount(hass, { recording_entity: "select.events", live_entity: "camera.stream" });
    expect(form.data._camera).toBe("camera.stream");
    add("select.second", "mqtt", "m").attributes.recordingUrl = "https://example.test/b";
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(form.data._camera).toBe("select.events");
  });

  it("resets a manual override in place while preserving the name, door and other options", async () => {
    const { hass, ring, add } = household();
    ring();
    add("sensor.time", "template", "r");
    const { form, editor, changes, change, section } = await mount(hass, {
      ...base, name: "Eingang", door_entity: "lock.front", show_name: true,
    });
    await change({ last_activity_entity: "sensor.time" });
    const field = section("sources")!.schema!.find(item => item.name === "_reset")!;
    expect(field).toBeDefined();
    const host = document.createElement("div");
    render(form.computeLabel(field), host);
    expect(host.textContent).toContain("Auf Automatik zurücksetzen");
    host.querySelector<HTMLElement>("ha-button")!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(2);
    expect(changes[1]).toMatchObject({ ...base, name: "Eingang", door_entity: "lock.front", show_name: true });
    expect(changes[1]).not.toHaveProperty("last_activity_entity");
    expect(form.data._integration).toBe("ring");
    expect(section("sources")?.title).toBe("Erweiterte Kameraeinstellungen");
    expect(section("sources")?.schema?.map(item => item.name)).not.toContain("_reset");
  });

  it("explains how to use a snapshot-only device without allowing a broken recording source", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.photo", "mqtt", "m");
    hass.devices!.m = { manufacturer: "Ring" };
    expect(availableIntegrations(cameraChoices(hass))).toEqual(["ring", "mqtt", "mixed"]);
    const { editor, change, changes } = await mount(hass);
    await change({ _integration: "mqtt" });
    expect(editor.shadowRoot!.querySelector("ha-alert")?.textContent).toContain("Event Select");
    expect(editor.shadowRoot!.querySelector("ha-alert")?.textContent).toContain("Gemischt");
    expect(changes).toHaveLength(0);
    hass.devices!.m.disabled_by = "user";
    expect(availableIntegrations(cameraChoices(hass))).toEqual(["ring"]);
  });

  it("matches exact hardware IDs in either direction and preserves manual assignments on return", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("sensor.time", "template", "r");
    const { form, changes, change, section } = await mount(hass, {
      ...base, name: "Eingang", door_entity: "lock.front", last_activity_entity: "sensor.time",
    });
    await change({ _integration: "mixed" });
    expect(changes[0]).toMatchObject({ ...base, name: "Eingang", snapshot_entity: "camera.photo", door_entity: "lock.front" });
    expect(section("sources")?.title).toBe("Erweiterte Kameraeinstellungen");
    await change({ _camera: "camera.photo" });
    expect(form.data._camera).toBe("camera.photo");
    expect(form.data._integration).toBe("mixed");
    expect(changes.at(-1)).toMatchObject({
      recording_entity: "select.events", live_entity: "camera.live", snapshot_entity: "camera.photo",
    });
    await change({ _integration: "ring" });
    expect(changes.at(-1)).toMatchObject({ ...base, last_activity_entity: "sensor.time" });
    expect(changes.at(-1)).not.toHaveProperty("snapshot_entity");
    expect(section("sources")?.title).toBe("Erweiterte Kameraeinstellungen · Manuell");
  });

  it("keeps an ambiguous pairing local until confirmed and allows cancellation", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.duplicate", "ring", "r", true);
    const { editor, changes, change, section } = await mount(hass);
    expect(cameraSetup(hass, cameraChoices(hass), "ring", "camera.clip")?.live_entity).toBe("");
    await change({ live_entity: "" });
    expect(section("sources")?.expanded).toBe(true);
    expect(changes).toHaveLength(0);
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button[appearance=plain]")!.click();
    await editor.updateComplete;
    expect(section("playback")).toBeDefined();
    expect(changes).toHaveLength(0);
  });

  it("handles a cleared required HA picker without publishing an invalid card", async () => {
    const { hass, ring } = household();
    ring();
    const { form, changes, change } = await mount(hass);
    await change({ recording_entity: undefined });
    expect(form.data.recording_entity).toBe("");
    expect(changes).toHaveLength(0);
    await change({ recording_entity: "camera.clip" });
    expect(changes[0]).toMatchObject(base);
  });

  it("switches between same-named cameras by device only and drops the previous lock", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.other_clip", "ring", "other");
    add("camera.other_live", "ring", "other", true);
    hass.devices!.other = { name: "Haustür" };
    const { changes, change, section } = await mount(hass, {
      ...base, name: "Entrance", door_entity: "lock.front", door_contact_entity: "binary_sensor.front",
    });
    expect(section("_camera")?.selector).toMatchObject({
      entity: { include_entities: ["camera.clip", "camera.other_clip"] },
    });
    await change({ _camera: "camera.other_clip" });
    expect(changes[0]).toMatchObject({ recording_entity: "camera.other_clip", live_entity: "camera.other_live" });
    for (const key of ["name", "door_entity", "door_contact_entity"]) expect(changes[0]).not.toHaveProperty(key);
  });

  it("keeps an explicit dashboard-only placement when camera controls are disabled", async () => {
    const { hass, ring } = household();
    ring();
    const { section, change, changes } = await mount(hass, {
      ...base, dashboard_controls: true, door_entity: "lock.front",
    });
    const picker = () => section("door_access")?.schema?.find(field => field.name === "door_control_location");
    expect(picker()?.selector).toMatchObject({ select: { options: [
      { value: "dashboard_and_viewer", label: "Dashboard und Vollbild" },
      { value: "viewer_only", label: "Nur Vollbild" },
      { value: "dashboard_only", label: "Nur Dashboard" },
    ] } });
    await change({ door_control_location: "dashboard_only" });
    await change({ dashboard_controls: false });
    expect(normalizeConfig(changes.at(-1)!)).toMatchObject({
      door_control_location: "dashboard_only", dashboard_controls: false, door_control_visibility: "live_only",
    });
    expect(picker()).toBeDefined();
    await change({ door_control_location: "viewer_only" });
    expect(picker()).toBeUndefined();
  });

  it("migrates active legacy settings, including false, and drops defaults across HA echoes", async () => {
    const { hass, ring } = household();
    ring();
    const { changes, change } = await mount(hass, {
      ...base, dashboard_behavior: "interactive", default_mode: "last_recording",
      dashboard_start: "live", autoplay_recording: false, preview_fallback: "last_recording",
      grid_options: { columns: 12, rows: "auto" },
    });
    await change({ show_name: true });
    const first: RingViewConfig = {
      type: "custom:ring-view", ...base, dashboard_controls: true, dashboard_tap_action: "play",
      opening_view: "live", dashboard_autoplay: true, fullscreen_autoplay_recording: false,
      show_name: true, preview_source: "default",
      grid_options: { columns: 12, rows: "auto" },
    };
    expect(changes[0]).toEqual(first);
    await change({ dashboard_autoplay: false });
    expect(changes[1]).not.toHaveProperty("dashboard_autoplay");
    expect(normalizeConfig(changes[1]!)).toEqual(normalizeConfig({ ...first, dashboard_autoplay: false }));
    await change({ show_name: false, fullscreen_autoplay_recording: true, opening_view: "last_recording" });
    expect(changes[2]).toEqual({
      ...base, type: first.type, grid_options: first.grid_options,
      dashboard_controls: true, dashboard_tap_action: "play", preview_source: "default",
    });
  });

  it("keeps the legacy Live fallback across unrelated edits until the opening view changes", async () => {
    const { hass, ring } = household();
    ring();
    const { form, changes, change } = await mount(hass, { ...base, default_mode: "live", remember_last_mode: true });
    const helper = () => form.computeHelper({ name: "dashboard_autoplay" });
    expect(helper()).toBeUndefined();
    await change({ dashboard_autoplay: true });
    expect(helper()).toContain("Live");
    expect(changes[0]).toEqual({ ...base, type: "custom:ring-view", opening_view: "last_used_or_live", dashboard_autoplay: true });
    expect(form.computeHelper({ name: "opening_view" })).toContain("Live");
    expect(form.data).not.toHaveProperty("default_mode");
    expect(form.data).not.toHaveProperty("remember_last_mode");
    expect(form.data.opening_view).toBe("last_used");
    await change({ opening_view: "last_recording" });
    expect(helper()).toBeUndefined();
    expect(changes[1]).toEqual({ type: "custom:ring-view", ...base, dashboard_autoplay: true });
  });

  it("writes only modern options on an edit and leaves extensions untouched", async () => {
    const { hass, ring } = household();
    ring();
    const external = { grid_options: { columns: 12 }, visibility: [{ condition: "screen" }], card_mod: { style: "ha-card {}" } };
    const legacy = { ...base, ...external, dashboard_behavior: "open_viewer", dashboard_start: "live",
      default_mode: "last_recording", remember_last_mode: false, autoplay_recording: true,
      dashboard_live_muted: true, show_pip_button: true, show_name: false } as const;
    const { form, changes, change } = await mount(hass, legacy);
    expect(changes).toHaveLength(0);
    for (const key of ["dashboard_behavior", "dashboard_start", "default_mode", "remember_last_mode", "autoplay_recording"]) {
      expect(form.data).not.toHaveProperty(key);
    }
    await change({ show_name: true });
    await change({ show_name: false });
    expect(changes[0]).toEqual({ ...base, ...external, type: "custom:ring-view", show_name: true });
    expect(changes[1]).toEqual({ ...base, ...external, type: "custom:ring-view" });
    expect(normalizeConfig(changes[1]!)).toEqual(normalizeConfig(legacy));
  });

  it("keeps each labeled audio switch independent", async () => {
    const { hass, ring } = household();
    ring();
    const { change, changes, form, section } = await mount(hass, { ...base, dashboard_controls: true });
    const keys = ["dashboard_recording_muted", "dashboard_live_muted", "recording_muted", "live_muted"] as const;
    const values = () => keys.map(key => form.data[key]);
    for (const key of keys) {
      const field = section("playback")!.schema!.find(item => item.name === key)!;
      expect(field.selector).toEqual({ boolean: {} });
      expect(form.computeLabel(field)).toBe(key.includes("recording") ? "Aufnahmen stumm" : "Live stumm");
      const expected = values();
      expected[keys.indexOf(key)] = !form.data[key];
      await change({ [key]: !form.data[key] });
      const saved = normalizeConfig(changes.at(-1)!);
      expect(keys.map(name => saved[name])).toEqual(expected);
      expect(values()).toEqual(expected);
    }
  });

  it.each([
    [{}, []],
    [{ opening_view: "last_used", dashboard_autoplay: true }, ["dashboard_recording_muted", "dashboard_live_muted"]],
    [{ opening_view: "live", dashboard_autoplay: true }, ["dashboard_live_muted"]],
    [{ dashboard_start: "live" }, []],
    [{ dashboard_start: "last_recording" }, []],
    [{ opening_view: "last_recording", dashboard_autoplay: true }, ["dashboard_recording_muted"]],
    [{ dashboard_tap_action: "play", default_mode: "live" }, ["dashboard_live_muted"]],
    [{ dashboard_tap_action: "play", remember_last_mode: true }, ["dashboard_recording_muted", "dashboard_live_muted"]],
    [{ dashboard_controls: true }, ["dashboard_recording_muted", "dashboard_live_muted"]],
  ] as const)("limits dashboard audio to reachable modes for %j", async (options, expected) => {
    const { hass, ring } = household();
    ring();
    const { section } = await mount(hass, { ...base, ...options });
    const fields = section("playback")!.schema!;
    expect(fields.filter(field => field.type === "divider")).toHaveLength(expected.length ? 1 : 0);
    expect(fields.some(field => field.type === "grid")).toBe(false);
    const names = fields.map(field => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.filter(name => name.startsWith("dashboard_"))).toEqual(expected);
    expect(names.includes("_audio_dashboard")).toBe(expected.length > 0);
    expect(names.slice(-4)).toEqual(["_fullscreen", "fullscreen_autoplay_recording", "recording_muted", "live_muted"]);
  });
});
