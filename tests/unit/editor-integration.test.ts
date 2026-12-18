import { normalizeConfig } from "../../src/config";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "lit";
import "../../src/ring-view-editor";
import type { ConfigFormSchema, HomeAssistant, RingViewConfig } from "../../src/types";
import { resolveCard, saveInput, selectable, sourcesChanged } from "../../src/utilities/camera-resolver";
import type { CardInput } from "../../src/types";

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
const mount = async (hass: HomeAssistant, config: CardInput = base) => {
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
    schema: ConfigFormSchema[]; data: RingViewConfig & { _camera?: string };
  };
  const change = async (patch: Record<string, unknown>) => {
    form.dispatchEvent(new CustomEvent("value-changed", { detail: { value: { ...form.data, ...patch } } }));
    await editor.updateComplete;
  };
  const section = (name: string) => form.schema.find(item => item.name === name)
    ?? form.schema.find(item => item.name === "sources")?.schema?.find(item => item.name === name);
  return { editor, form, changes, change, section };
};

afterEach(() => document.querySelectorAll("ring-view-editor").forEach(editor => editor.remove()));

describe("native setup and integration detection", () => {
  it("can pin a separate history camera and restore automatic selection", async () => {
    const { hass, add } = household();
    add("camera.clear", "reolink", "reolink", true);
    add("camera.objects", "frigate", "frigate");
    const { section, change, changes } = await mount(hass, { entity: "camera.clear" });
    expect(section("history_camera")).toBeTruthy();
    await change({ history_camera: "camera.objects" });
    expect(changes.at(-1)).toMatchObject({ entity: "camera.clear", history_camera: "camera.objects" });
    expect(changes.at(-1)).not.toHaveProperty("live_entity");
    await change({ _history: false });
    expect(changes.at(-1)).toMatchObject({ history_source: false, history_camera: "camera.objects" });
    expect(section("history_camera")).toBeTruthy();
    await change({ _history: true });
    expect(changes.at(-1)).not.toHaveProperty("history_source");
    await change({ history_camera: undefined });
    expect(changes.at(-1)).not.toHaveProperty("history_camera");
  });

  it.each(["toolbar", "bottom"] as const)("preserves %s while controls are hidden and omits the default on save", async position => {
    const { hass, ring } = household();
    ring();
    const { section, change, changes, form } = await mount(hass, { entity: "camera.live" });
    const layout = () => section("dashboard")?.schema?.find(s => s.name === "dashboard_control_layout");
    expect(layout()).toBeUndefined();
    await change({ dashboard_controls: true });
    expect(form.computeLabel(layout()!)).toBe("Anordnung der Bedienelemente");
    expect(form.data.dashboard_control_layout).toBe("overlay");
    expect(layout()?.selector).toMatchObject({ select: { options: [
      { value: "overlay" }, { value: "toolbar", label: "Obere Symbolleiste" },
      { value: "bottom", label: "Untere Symbolleiste" },
    ] } });
    await change({ dashboard_control_layout: position });
    await change({ dashboard_controls: false });
    expect(layout()).toBeUndefined();
    expect(changes.at(-1)).toMatchObject({ entity: "camera.live", dashboard_control_layout: position });
    await change({ dashboard_controls: true });
    expect(form.data.dashboard_control_layout).toBe(position);
    await change({ dashboard_control_layout: "overlay" });
    expect(changes.at(-1)).not.toHaveProperty("dashboard_control_layout");
  });

  it("shows just the native camera picker despite unrelated MQTT devices and disabled selectors", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.cat", "mqtt", "other");
    hass.entities!["camera.cat"]!.original_name = "Snapshot";
    add("select.disabled", "mqtt", "x").attributes.eventId = "42";
    hass.entities!["select.disabled"]!.disabled_by = "user";
    add("camera.rtsp", "generic", "x", true);
    add("select.unrelated", "mqtt", "other").attributes.eventId = "42";
    const { section, changes } = await mount(hass);
    expect(section("_integration")).toBeUndefined();
    for (const name of ["_recordings", "_snapshot", "_live"]) expect(section(name)).toBeUndefined();
    expect(section("_camera")?.selector).toMatchObject({
      entity: { include_entities: ["camera.clip", "camera.live", "camera.cat", "camera.rtsp"] },
    });
    expect(section("sources")?.type).toBe("expandable");
    expect(section("sources")?.schema?.map(item => item.name)).toContain("snapshot_entity");
    expect(changes).toHaveLength(0);
  });

  it.each(["reolink", "unifiprotect", "generic", "onvif", "frigate", "other", "mqtt"])(
    "keeps the selected %s channel and omits recording controls", async platform => {
      const { hass, add } = household();
      add("camera.low", platform, "nvr", true);
      add("camera.high", platform, "nvr", true);
      add("camera.snapshot", platform, "nvr");
      add("lock.front", "lock", "nvr");
      const { form, section, changes, change } = await mount(hass, { entity: "camera.low" });
      expect(form.data.live_entity).toBe("camera.low");
      expect(form.data.recording_entity).toBe("");
      expect(form.data.door_entity).toBeUndefined();
      expect(form.data.snapshot_entity).toBeUndefined();
      expect(section("dashboard")?.schema?.map(f => f.name)).not.toContain("opening_view");
      expect(section("playback")?.schema?.map(f => f.name)).toEqual(["_fullscreen", "live_muted"]);
      await change({ show_name: true });
      expect(changes[0]).toEqual({ type: "custom:ring-view", entity: "camera.low", show_name: true });
    });

  it.each(["camera.live", "camera.clip", "camera.photo", "select.events"])(
    "finds verified Ring and MQTT siblings of %s without provider controls", async entity => {
      const { hass, ring, mqtt, add } = household();
      ring(); mqtt();
      add("camera.rtsp", "generic", "m", true);
      add("binary_sensor.ding", "mqtt", "m").attributes.lastDing = 123;
      add("event.front", "ring", "r").attributes.device_class = "doorbell";
      const { form, section, change, changes } = await mount(hass, { entity });
      expect(form.data).toMatchObject({ live_entity: "camera.live", snapshot_entity: "camera.photo",
        recording_entity: entity.startsWith("select.") ? "select.events" : "camera.clip",
        doorbell_entity: "event.front" });
      expect(section("_recordings")).toBeUndefined();
      await change({ live_entity: "camera.rtsp" });
      expect(changes[0]).toEqual({ type: "custom:ring-view", entity, live_entity: "camera.rtsp" });
      await change({ recording_entity: undefined });
      expect(changes[1]).toMatchObject({ recording_entity: false });
      expect(form.data.recording_entity).toBe("");
      const host = document.createElement("div");
      render(form.computeLabel(section("_reset")!), host);
      host.querySelector("ha-button")!.dispatchEvent(new Event("click"));
      await Promise.resolve();
      expect(changes[2]).toEqual({ type: "custom:ring-view", entity });
    });

  it("uses the chosen Event Select activity without persisting detected motion sensors", async () => {
    const { hass, add, ring, mqtt } = household();
    ring(); mqtt();
    add("binary_sensor.motion", "mqtt", "m").attributes.lastMotionTime = 500;
    add("binary_sensor.other", "mqtt", "nvr").attributes.lastMotionTime = 501;
    const { form, change, changes } = await mount(hass, { entity: "camera.live" });
    await change({ recording_entity: "select.events" });
    expect(form.data.last_activity_entity).toBe("binary_sensor.motion");
    expect(form.data.recording_selection).toBe("newest");
    expect(changes[0]).not.toHaveProperty("last_activity_entity");
    await change({ last_activity_entity: undefined });
    expect(changes[1]).toMatchObject({ last_activity_entity: false });
    expect(form.computeHelper({ name: "last_activity_entity" })).toContain("Deaktiviert");
    expect(form.data.recording_selection).toBe("selected");
    await change({ recording_entity: "camera.clip" });
    expect(form.data.last_activity_entity).toBeUndefined();
  });

  it("omits the default MQTT choice and preserves manual selection through discovery", async () => {
    const { hass, mqtt, add } = household();
    mqtt();
    const entity = "select.events";
    const input = { entity, recording_selection: "newest" } as const;
    const saved = saveInput(input);
    expect(saved).toEqual({ type: "custom:ring-view", entity });
    expect(resolveCard(saved, hass).recording_selection).toBe("selected");
    add("binary_sensor.motion", "mqtt", "m").attributes.lastMotionTime = 500;
    expect(resolveCard(saved, hass).recording_selection).toBe("newest");
    const { change, changes } = await mount(hass, saved);
    await change({ recording_selection: "selected" });
    expect(changes[0]).toEqual({ ...saved, recording_selection: "selected" });
    await change({ recording_selection: "newest" });
    expect(changes[1]).toEqual(saved);
    expect(saveInput({ ...input, last_activity_entity: false })).toEqual({ ...saved, last_activity_entity: false });
  });

  it("keeps a working camera selectable before its first press and during an optional source outage", async () => {
    const { hass, add, ring, mqtt } = household();
    ring(); mqtt();
    const button = add("event.front", "ring", "r");
    button.attributes.device_class = "doorbell";
    button.state = "unknown";
    hass.states["camera.photo"]!.state = "unavailable";
    add("camera.back", "onvif", "other", true);
    const { change, changes, form } = await mount(hass, { entity: "camera.back" });
    await change({ _camera: "camera.live" });
    expect(changes[0]).toEqual({ type: "custom:ring-view", entity: "camera.live" });
    expect(form.data.doorbell_entity).toBe("event.front");
    expect(form.data.live_entity).toBe("camera.live");
    expect(form.data.snapshot_entity).toBe("camera.photo");
  });

  it("requires confirmation across channels on one recorder and never transfers a lock", async () => {
    const { hass, add } = household();
    add("camera.front", "reolink", "nvr", true);
    add("camera.back", "reolink", "nvr", true);
    const { change, changes, editor } = await mount(hass, { entity: "camera.front", name: "Entrance",
      door_entity: "lock.front", door_contact_entity: "binary_sensor.front" });
    await change({ live_entity: "camera.back" });
    expect(changes).toHaveLength(0);
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])")!.click();
    expect(changes[0]).toEqual({ type: "custom:ring-view", entity: "camera.front", live_entity: "camera.back" });
  });

  it("rechecks arriving siblings and ignores changes to unrelated entities", () => {
    const { hass, ring, add } = household();
    ring(); add("camera.back", "ring", "other", true);
    const input = { entity: "camera.clip" };
    const earlier = { ...hass, states: { ...hass.states } };
    delete earlier.states["camera.live"];
    expect(resolveCard(input, earlier).live_entity).toBe("");
    expect(sourcesChanged(earlier, hass, input)).toBe(true);
    const paired = resolveCard(input, hass);
    expect(paired.live_entity).toBe("camera.live");
    const away = { ...hass, states: { ...hass.states, "camera.live": {
      entity_id: "camera.live", state: "unavailable", attributes: {},
    } } };
    expect(resolveCard(input, away, paired).live_entity).toBe("camera.live");
    expect(resolveCard({ entity: "camera.live" }, away).recording_entity).toBe("");
    const unrelated = { ...hass, states: { ...hass.states } };
    delete unrelated.states["camera.back"];
    expect(sourcesChanged(hass, unrelated, input)).toBe(false);
  });

  it("resolves a disabled primary selector after hass arrives without using it as a camera", () => {
    const { hass, mqtt } = household();
    mqtt();
    const input = { entity: "select.events", recording_entity: false } as const;
    expect(resolveCard(input).snapshot_entity).toBeUndefined();
    expect(resolveCard(input, hass).snapshot_entity).toBe("camera.photo");
    expect(() => resolveCard({ ...input, snapshot_entity: false, live_entity: false })).toThrow();
  });

  it("offers a working reset for YAML that disables the only possible image", async () => {
    const { hass, add } = household();
    add("camera.image", "reolink", "r");
    const { changes, editor, form, section } = await mount(hass, { entity: "camera.image", snapshot_entity: false });
    expect(section("sources")?.expanded).toBe(true);
    expect(editor.shadowRoot!.querySelector("ha-alert")).not.toBeNull();
    const host = document.createElement("div");
    render(form.computeLabel(section("_reset")!), host);
    host.querySelector<HTMLElement>("ha-button")!.click();
    await editor.updateComplete;
    expect(changes[0]).toEqual({ type: "custom:ring-view", entity: "camera.image" });
    expect(form.data.snapshot_entity).toBe("camera.image");
  });

  it("refuses to clear the final image and keeps the editor recoverable", async () => {
    const { hass, add } = household();
    add("camera.image", "reolink", "r");
    const { change, changes, editor, form } = await mount(hass, { entity: "camera.image" });
    await change({ snapshot_entity: undefined });
    expect(changes).toHaveLength(0);
    expect(editor.shadowRoot!.querySelector("ha-alert")).not.toBeNull();
    expect(form.data.snapshot_entity).toBe("camera.image");
  });

  it("waits for registry identity before offering an MQTT selector", () => {
    const { hass, mqtt } = household();
    mqtt();
    const first = { ...hass, entities: undefined };
    expect(selectable(first, "select.events")).toBe(false);
    expect(resolveCard({ entity: "select.events" }, first).recording_selection).toBe("selected");
    expect(selectable(hass, "select.events")).toBe(true);
    hass.entities!["select.events"]!.platform = "other";
    expect(selectable(hass, "select.events")).toBe(false);
    expect(() => resolveCard({ entity: "select.events" }, hass)).toThrow();
  });

  it.each(["live_entity", "recording_entity"] as const)("keeps %s stable through transient outages", key => {
    const { hass, add } = household();
    const state = add("camera.outside", "custom", "front", key === "live_entity");
    if (key === "recording_entity") state.attributes.video_url = "/api/play";
    const input = { entity: state.entity_id };
    const online = resolveCard(input, hass);
    state.state = "unavailable";
    state.attributes = {};
    expect(resolveCard(input, hass, online)[key]).toBe(state.entity_id);
  });

  it("prefers an available stream over an unavailable Ring camera in a new card", async () => {
    await import("../../src/ring-view");
    const { hass, ring, add } = household();
    ring(); add("camera.onvif", "onvif", "other", true);
    hass.states["camera.live"]!.state = "unavailable";
    const card = customElements.get("ring-view") as typeof import("../../src/ring-view").RingView;
    expect(card.getStubConfig(hass)).toMatchObject({ entity: "camera.onvif" });
  });

  it("preserves explicit assignments on unrelated edits and refuses reset during outages", async () => {
    const { hass, ring, mqtt } = household();
    ring(); mqtt();
    const { form, changes, change, section, editor } = await mount(hass, {
      entity: "camera.live", snapshot_entity: "camera.photo", last_activity_entity: false,
      door_entity: "lock.front", name: "Front",
    });
    const host = document.createElement("div");
    render(form.computeLabel(section("_reset")!), host);
    hass.states["camera.photo"]!.state = "unavailable";
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(section("_reset")).toBeUndefined();
    host.querySelector("ha-button")!.dispatchEvent(new Event("click"));
    expect(changes).toHaveLength(0);
    await change({ show_name: true });
    expect(changes[0]).toMatchObject({ snapshot_entity: "camera.photo", last_activity_entity: false,
      name: "Front", door_entity: "lock.front", show_name: true });
  });

  it("preserves a custom activity sensor and manual snapshot across Event Select changes", async () => {
    const { hass, ring, mqtt, add } = household();
    ring(); mqtt(); add("sensor.custom", "other", "r");
    const { change, changes, form } = await mount(hass, { entity: "camera.live", last_activity_entity: "sensor.custom",
      snapshot_entity: "camera.photo", preview_source: "snapshot", two_way_audio: true, door_entity: "lock.front" });
    for (const id of ["select.events", "camera.clip"]) {
      await change({ recording_entity: id });
      expect(form.data).toMatchObject({ recording_entity: id, preview_source: "snapshot", two_way_audio: true,
        last_activity_entity: "sensor.custom", door_entity: "lock.front" });
    }
    expect(changes).toHaveLength(2);
  });

  it("requires confirmation for an external stream and rechecks availability when confirmed", async () => {
    const { hass, ring, add } = household();
    ring(); const stream = add("camera.alternate", "generic", "other", true);
    const { change, editor, changes } = await mount(hass, { entity: "camera.live", door_entity: "lock.front" });
    await change({ live_entity: "camera.alternate" });
    expect(changes).toHaveLength(0);
    stream.state = "unavailable";
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])")!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(0);
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button[appearance=plain]")!.click();
    stream.state = "idle";
    await change({ live_entity: "camera.alternate" });
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])")!.click();
    expect(changes[0]).not.toHaveProperty("door_entity");
  });

  it("clears access and title after choosing a different same-named camera", async () => {
    const { hass, ring, add } = household();
    ring(); add("camera.other", "reolink", "b", true);
    const { changes, change } = await mount(hass, { ...base, door_entity: "lock.front", name: "Front",
      door_contact_entity: "binary_sensor.front", talkback_provider: "ring_view" });
    await change({ _camera: "camera.other" });
    expect(changes[0]).toEqual({ type: "custom:ring-view", entity: "camera.other" });
  });

  it.each(["camera.live", "camera.photo", "camera.rtsp"])("rejects %s as a recording without saving", async id => {
    const { hass, ring, mqtt, add } = household();
    ring(); mqtt(); add("camera.rtsp", "generic", "m", true);
    hass.states["camera.live"]!.attributes.video_url = "https://example.test/a";
    const { change, changes, editor } = await mount(hass, { entity: "camera.live" });
    await change({ recording_entity: id });
    expect(changes).toHaveLength(0);
    expect(editor.shadowRoot!.querySelector("ha-alert")).not.toBeNull();
  });

  it("supports real recording URLs, still cameras, explicit overrides and absent registries", async () => {
    const { hass, add } = household();
    add("camera.clip", "custom", "r").attributes.video_url = "https://example.test/a";
    add("camera.photo", "custom", "r");
    add("camera.live", "custom", "r", true);
    delete hass.entities;
    const { section, form, change } = await mount(hass, { entity: "camera.photo" });
    expect(section("playback")).toBeUndefined();
    await change({ _camera: "camera.clip" });
    expect(form.data.recording_entity).toBe("camera.clip");
    expect(section("features")?.schema?.map(item => item.name)).toEqual(["show_snapshot_button"]);
    expect(resolveCard({ entity: "camera.live" }, hass).live_entity).toBe("camera.live");
    expect(saveInput({ entity: "camera.live", recording_entity: false, show_name: false }))
      .toEqual({ entity: "camera.live", type: "custom:ring-view", recording_entity: false });
  });

  it.each([
    ["en", "Card behavior", "Tap action", "Card", "Fullscreen", "Card only", "Card and fullscreen"],
    ["de", "Kartenverhalten", "Aktion beim Tippen", "Karte", "Vollbild", "Nur Karte", "Karte und Vollbild"],
    ["fr", "Comportement de la carte", "Action au toucher", "Carte", "Plein écran", "Carte uniquement", "Carte et plein écran"],
  ])("distinguishes the behavior section from audio and door placement in %s", async (
    language, behavior, tap, card, fullscreen, only, both,
  ) => {
    const { hass, ring } = household();
    ring();
    const { section, form, changes } = await mount({ ...hass, language }, {
      ...base, dashboard_controls: false, dashboard_tap_action: "play",
      door_entity: "lock.front", door_control_location: "dashboard_only",
    });
    const field = (group: string, name: string) => section(group)!.schema!.find(item => item.name === name)!;
    expect(form.computeLabel(section("dashboard")!)).toBe(behavior);
    expect(form.computeLabel(field("dashboard", "dashboard_tap_action"))).toBe(tap);
    expect(form.computeLabel(field("playback", "_audio_dashboard"))).toBe(card);
    expect(form.computeLabel(field("playback", "_fullscreen"))).toBe(fullscreen);
    const placement = field("door_access", "door_control_location");
    expect(form.computeHelper(placement)).toContain(behavior);
    expect(placement.selector).toMatchObject({ select: { options: [
      { value: "dashboard_and_viewer", label: both },
      { value: "viewer_only" },
      { value: "dashboard_only", label: only },
    ] } });
    expect(changes).toHaveLength(0);
  });

  it("keeps an explicit dashboard-only placement when camera controls are disabled", async () => {
    const { hass, ring } = household();
    ring();
    const { section, change, changes } = await mount(hass, {
      ...base, dashboard_controls: true, door_entity: "lock.front",
    });
    const picker = () => section("door_access")?.schema?.find(field => field.name === "door_control_location");
    expect(picker()?.selector).toMatchObject({ select: { options: [
      { value: "dashboard_and_viewer", label: "Karte und Vollbild" },
      { value: "viewer_only", label: "Nur Vollbild" },
      { value: "dashboard_only", label: "Nur Karte" },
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

describe("camera role and channel regressions", () => {
  it.each(["live_entity", "recording_entity"] as const)("retains %s through offline edits", async key => {
    const { hass, add } = household();
    const camera = add("camera.test", "custom", "front", key === "live_entity");
    if (key === "recording_entity") camera.attributes.video_url = "/api/play";
    const { editor, form, change, changes } = await mount(hass, { entity: camera.entity_id });
    editor.hass = { ...hass, states: { [camera.entity_id]: { ...camera, state: "unavailable", attributes: {} } } };
    await editor.updateComplete;
    expect(form.data[key]).toBe(camera.entity_id);
    await change({ show_name: true });
    expect(form.data[key]).toBe(camera.entity_id);
    expect(changes[0]).not.toHaveProperty(key);
    editor.hass = hass;
    await editor.updateComplete;
    expect(form.data[key]).toBe(camera.entity_id);
  });

  it("keeps a known Ring sibling while its state is missing", () => {
    const { hass, ring } = household();
    ring();
    const input = { entity: "camera.clip" };
    const previous = resolveCard(input, hass);
    delete hass.states["camera.live"];
    expect(resolveCard(input, hass, previous).live_entity).toBe("camera.live");
    expect(resolveCard({ ...input, live_entity: false }, hass, previous).live_entity).toBe("");
  });

  it("keeps the identified recording and doorbell when Ring Live starts offline", () => {
    const { hass, add, ring, mqtt } = household();
    ring(); mqtt();
    add("event.front", "ring", "r").attributes.device_class = "doorbell";
    Object.assign(hass.states["camera.live"]!, { state: "unavailable", attributes: {} });
    expect(resolveCard({ entity: "camera.photo" }, hass)).toMatchObject({
      live_entity: "", recording_entity: "camera.clip", doorbell_entity: "event.front",
    });
  });

  it.each(["snapshot_entity", "recording_entity"] as const)("protects door access on a shared %s change", async key => {
    const { hass, add } = household();
    for (const id of ["camera.one", "camera.two"]) {
      const cam = add(id, "custom", "nvr");
      if (key === "recording_entity") cam.attributes.video_url = "/api/" + id;
    }
    const { editor, change, changes } = await mount(hass, {
      entity: "camera.one", name: "Side", door_entity: "lock.side", door_contact_entity: "binary_sensor.side",
    });
    await change({ [key]: "camera.two" });
    expect(changes).toHaveLength(0);
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])")!.click();
    expect(changes[0]).toEqual({ type: "custom:ring-view", entity: "camera.one", [key]: "camera.two" });
  });

  it.each(["nvr", "other"])("checks legacy recording changes on %s before saving", async device => {
    const { hass, add } = household();
    add("camera.clip", "custom", "nvr").attributes.video_url = "/api/front";
    add("camera.live", "custom", "nvr", true);
    add("camera.rear", "custom", device).attributes.video_url = "/api/rear";
    const { editor, changes, change } = await mount(hass, {
      ...base, name: "Front", door_entity: "lock.front", door_contact_entity: "binary_sensor.front",
      door_control_visibility: "all_views", door_hold_to_activate: false,
    });
    await change({ recording_entity: "camera.rear" });
    expect(changes).toHaveLength(0);
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])")!.click();
    expect(changes).toEqual([{ type: "custom:ring-view", ...base, recording_entity: "camera.rear" }]);
  });

  it("does not imply newest-event selection with an explicitly disabled activity source", () => {
    const { hass, mqtt } = household();
    mqtt();
    expect(resolveCard({ entity: "select.events", last_activity_entity: false,
      recording_selection: "newest" }, hass).recording_selection).toBe("selected");
  });

  it.each([["en", "must be"], ["fr-CH", "doit"], ["de-DE", "muss"]])(
    "uses the active HA language for invalid YAML in %s", (language, phrase) => {
      const { hass } = household();
      hass.language = language;
      expect(() => resolveCard({ entity: "camera.test", show_name: "false" } as unknown as CardInput, hass))
        .toThrow(new RegExp({ en: "without quotes", "fr-CH": "guillemets", "de-DE": "Anführungszeichen" }[language]!));
      expect(() => resolveCard({ ...base, opening_view: "wrong" } as unknown as CardInput, hass))
        .toThrow(new RegExp(phrase));
    });
});

it("keeps explicitly mixed images, dashboard streams and history independent", async () => {
  const { hass, add } = household();
  add("camera.clear", "reolink", "gate", true);
  add("camera.stream", "mqtt", "bridge", true);
  add("camera.events", "frigate", "archive");
  add("image.person", "frigate", "archive");
  add("camera.nvr", "unifiprotect", "nvr", true);
  const { section, change, changes } = await mount(hass, { entity: "camera.clear" });
  expect(section("event_image_entity")).toBeTruthy();
  expect(section("dashboard_stream")?.selector).toMatchObject({
    entity: { include_entities: ["camera.stream", "camera.nvr"] },
  });
  await change({ event_image_entity: "image.person", dashboard_stream: "camera.stream" });
  await change({ history_camera: "camera.events" });
  await change({ history_camera: "camera.nvr" });
  expect(changes.at(-1)).toMatchObject({ entity: "camera.clear", dashboard_stream: "camera.stream",
    history_camera: "camera.nvr", event_image_entity: "image.person" });
  expect(section("_reset")).toBeTruthy();
});
