import { normalizeConfig } from "../../src/config";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "lit";
import "../../src/ring-view-editor";
import type { ConfigFormSchema, HomeAssistant, RingViewConfig } from "../../src/types";
import { physicalCameras, cameraChoices, cameraSetup } from "../../src/utilities/camera-setup";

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
    schema: ConfigFormSchema[]; data: RingViewConfig & { _camera?: string; _recordings?: string; _live?: string; _snapshot?: string };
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
      entity: { include_entities: ["camera.clip"] },
    });
    expect(section("sources")?.title).toBe("Kameraquellen · Ring");
    expect(section("sources")?.schema?.map(item => item.name)).toContain("snapshot_entity");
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
    expect(section("_camera")).toBeDefined();
    expect(changes).toHaveLength(0);
  });

  it("keeps a manually selected stream on that card only", async () => {
    const { hass, mqtt, add } = household();
    mqtt();
    add("camera.generic", "generic", "rtsp", true);
    const choices = cameraChoices(hass);
    expect(physicalCameras(hass, choices)).toHaveLength(1);
    expect(cameraSetup(hass, choices, physicalCameras(hass, choices)[0]!)).toMatchObject({
      snapshot_entity: "camera.photo", live_entity: "",
    });
    const { section, change, changes } = await mount(hass, {
      recording_entity: "select.events", live_entity: "camera.generic", preview_fallback: "snapshot",
    });
    expect(section("_live")).toBeUndefined();
    expect(section("dashboard")?.schema?.some(field => field.name === "preview_source")).toBe(false);
    await change({ show_name: true });
    expect(normalizeConfig(changes[0]!)).toMatchObject({ preview_fallback: "snapshot", preview_source: "last_recording" });
  });

  it("shows only a unique matching available stream and keeps snapshots independent", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.other", "reolink", "other", true);
    const rtsp = add("camera.rtsp", "generic", "rtsp", true);
    hass.devices!.rtsp = { connections: [["mac", "11:22:33:44:55:66"]] };
    const camera = () => physicalCameras(hass, cameraChoices(hass))[0]!;
    rtsp.state = "unavailable";
    expect(camera().stream).toBeUndefined();
    rtsp.state = "streaming";
    hass.entities!["camera.rtsp"]!.disabled_by = "user";
    expect(camera().stream).toBeUndefined();
    delete hass.entities!["camera.rtsp"]!.disabled_by;
    const { section, change, changes, form } = await mount(hass);
    expect(section("_live")?.selector).toEqual({ select: { mode: "box", options: [
      { label: "Ring", value: "camera.live" }, { label: "RTSP", value: "camera.rtsp" },
    ] } });
    await change({ _live: "camera.other" });
    expect(changes).toHaveLength(0);
    await change({ _live: "camera.rtsp" });
    expect(changes[0]).toMatchObject({ live_entity: "camera.rtsp", snapshot_entity: "camera.live" });
    expect(form.data._snapshot).toBe("camera.live");
    await change({ _snapshot: "camera.photo" });
    await change({ _live: "camera.live" });
    expect(changes[2]).toMatchObject({ ...base, snapshot_entity: "camera.photo" });
    add("camera.more", "generic", "m", true);
    expect(camera().stream).toBeUndefined();
  });

  it("groups a matched camera once and switches recordings without forcing RTSP or changing a saved card", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.other", "reolink", "other", true);
    const saved = { ...base, name: "Entrance", door_entity: "lock.front", two_way_audio: true };
    const { editor, change, changes, form, section } = await mount(hass, saved);
    expect(section("_camera")?.selector).toEqual({ entity: { include_entities: ["camera.clip"] } });
    expect(form.schema.map(f => f.name)).toEqual(["_camera", "sources", "dashboard", "card_appearance",
      "features", "door_access", "playback"]);
    expect(section("sources")?.schema?.slice(0, 5).map(f => f.name)).toEqual([
      "_recordings", "_snapshot", "_before_overrides", "_overrides", "recording_entity",
    ]);
    expect(section("_before_overrides")?.type).toBe("divider");
    expect(form.computeLabel(section("sources")!)).toBe("Kameraquellen · Ring");
    expect(section("_recordings")?.selector).toEqual({ select: { mode: "box", options: [
      { value: "camera.clip", label: "Ring" }, { value: "select.events", label: "Ring-MQTT" },
    ] } });
    expect(form.data).toMatchObject({ _camera: "camera.clip", _recordings: "camera.clip", _snapshot: "camera.live" });
    expect(changes).toHaveLength(0);
    await change({ show_pip_button: false });
    expect(changes[0]).toMatchObject(saved);
    expect(changes[0]).not.toHaveProperty("snapshot_entity");
    await change({ _recordings: "select.events" });
    expect(changes[1]).toMatchObject({ ...saved, recording_entity: "select.events", recording_selection: "selected" });
    expect(changes[1]).not.toHaveProperty("snapshot_entity");
    expect(form.data._camera).toBe("camera.clip");
    expect(section("sources")?.title).toBe("Kameraquellen · Ring + Ring-MQTT");
    expect(editor.shadowRoot!.textContent).not.toContain("RTSP");
    expect(Object.keys(changes[1]!).some(key => key.startsWith("_"))).toBe(false);
    await change({ _snapshot: "camera.photo" });
    expect(changes[2]).toMatchObject({ recording_entity: "select.events", snapshot_entity: "camera.photo" });
    await change({ _recordings: "camera.clip" });
    expect(changes[3]).toMatchObject({ ...saved, snapshot_entity: "camera.photo" });
    await change({ _snapshot: "camera.live" });
    expect(changes[4]).not.toHaveProperty("snapshot_entity");
  });

  it("prefers official recordings, Live and Ding, with MQTT stills and a Ding fallback", () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.rtsp", "generic", "m", true);
    add("event.ding", "ring", "r").attributes.device_class = "doorbell";
    add("binary_sensor.ding", "mqtt", "m").attributes.lastDingTime = "1";
    add("binary_sensor.motion", "mqtt", "m").attributes.lastMotionTime = "2";
    const setup = (id?: string) => {
      const choices = cameraChoices(hass);
      return cameraSetup(hass, choices, physicalCameras(hass, choices)[0]!, id);
    };
    expect(setup()).toMatchObject({ ...base, snapshot_entity: "camera.photo", doorbell_entity: "event.ding" });
    expect(setup("select.events")).toMatchObject({ live_entity: "camera.live", doorbell_entity: "event.ding",
      last_activity_entity: "binary_sensor.motion", recording_selection: "newest" });
    hass.states["event.ding"]!.state = "unavailable";
    expect(setup().doorbell_entity).toBe("binary_sensor.ding");
  });

  it("can finish an incomplete setup when a stream is added without reopening the editor", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    hass.devices!.m = { name: "Different camera" };
    const { editor, changes, change, section } = await mount(hass);
    await change({ _camera: "camera.photo" });
    expect(section("sources")?.expanded).toBe(true);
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
    hass.devices!.m = { name: "Different camera" };
    const other = add("camera.unpaired", "generic", "other", true);
    add("camera.offline", "generic", "offline", true).state = "unavailable";
    add("camera.disabled", "generic", "disabled", true);
    hass.entities!["camera.disabled"]!.disabled_by = "user";
    const { editor, change, changes, form, section } = await mount(hass, { ...base, name: "Entrance" });
    const confirm = () => editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])");
    await change({ _camera: "camera.photo" });
    expect(section("sources")?.expanded).toBe(true);
    expect(section("sources")?.schema?.find(f => f.name === "live_entity")?.selector)
      .toEqual({ entity: { include_entities: ["camera.live", "camera.unpaired"] } });
    expect(section("sources")?.title).toContain("·");
    for (const live_entity of ["camera.photo", "camera.offline", "camera.disabled"]) {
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
    expect(form.data).toMatchObject({ ...base, name: "Entrance", _camera: "camera.clip" });
    expect(changes).toHaveLength(0);
    other.state = "idle";
    await change({ _camera: "camera.photo" });
    await change({ live_entity: "camera.unpaired" });
    confirm()!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ recording_entity: "select.events", live_entity: "camera.unpaired" });
    expect(form.data._camera).toBe("camera.photo");
  });

  it("does not advertise orphaned Ring-MQTT entities but keeps a configured source during an outage", () => {
    const { hass, ring, mqtt } = household();
    ring();
    mqtt();
    hass.states["select.events"]!.state = "unavailable";
    hass.states["camera.photo"]!.state = "unavailable";
    expect(cameraChoices(hass).mqtt).toEqual([]);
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
    expect(form.data._camera).toBe("camera.clip");
    expect(section("sources")?.title).toBe("Kameraquellen · Ring");
    expect(section("sources")?.schema?.map(item => item.name)).not.toContain("_reset");
  });

  it("offers a matching snapshot independently of Event Select", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.photo", "mqtt", "m");
    hass.devices!.m = { manufacturer: "Ring", identifiers: [["mqtt", "112233445566"]] };
    const { change, changes, section } = await mount(hass);
    expect(section("_recordings")).toBeUndefined();
    expect(section("_snapshot")).toBeDefined();
    await change({ _snapshot: "camera.photo" });
    expect(changes[0]).toMatchObject({ ...base, snapshot_entity: "camera.photo" });
    hass.devices!.m.disabled_by = "user";
    expect(cameraChoices(hass).snapshots).toEqual([]);
  });

  it("restores manual activity and preview on return and respects explicit snapshot previews", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("sensor.time", "template", "r");
    const { changes, change } = await mount(hass, {
      ...base, name: "Eingang", door_entity: "lock.front", last_activity_entity: "sensor.time",
      snapshot_entity: "camera.photo", preview_source: "newest",
    });
    await change({ _recordings: "select.events" });
    expect(changes[0]).toMatchObject({ preview_source: "snapshot", live_entity: "camera.live" });
    await change({ _recordings: "camera.clip" });
    expect(changes[1]).toMatchObject({ ...base, last_activity_entity: "sensor.time", preview_source: "newest" });
    await change({ _snapshot: "camera.live" });
    expect(changes[2]).toMatchObject({ ...base, snapshot_entity: "camera.live", preview_source: "newest" });
  });

  it("restores all automatic defaults in one step without changing the physical camera", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.rtsp", "generic", "m", true);
    add("event.ding", "ring", "r").attributes.device_class = "doorbell";
    const { form, editor, changes, section } = await mount(hass, {
      recording_entity: "select.events", live_entity: "camera.rtsp", name: "Entrance",
      door_entity: "lock.front", snapshot_entity: "camera.live",
    });
    const field = section("sources")!.schema!.find(item => item.name === "_reset")!;
    const host = document.createElement("div");
    render(form.computeLabel(field), host);
    host.querySelector<HTMLElement>("ha-button")!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ ...base, snapshot_entity: "camera.photo", doorbell_entity: "event.ding",
      name: "Entrance", door_entity: "lock.front" });
    expect(section("sources")?.schema?.map(item => item.name)).not.toContain("_reset");
  });

  it("does not apply an unavailable recording after a manual match is confirmed", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    hass.devices!.m = { name: "Other" };
    add("camera.generic", "generic", "other", true);
    const { editor, changes, change } = await mount(hass);
    await change({ _camera: "camera.photo" });
    await change({ live_entity: "camera.generic" });
    hass.states["select.events"]!.state = "unavailable";
    editor.shadowRoot!.querySelector<HTMLElement>("ha-button:not([appearance])")!.click();
    await editor.updateComplete;
    expect(changes).toHaveLength(0);
  });

  it("restores a matched Live stream without discarding the door or title", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.external", "generic", "outside", true);
    const door = { name: "Entrance", door_entity: "lock.front", door_contact_entity: "binary_sensor.front" };
    const external = { ...base, ...door, live_entity: "camera.external" };
    const { form, editor, changes, section } = await mount(hass, external);
    expect(section("sources")?.title).toBe("Kameraquellen · Benutzerdefiniert");
    const host = document.createElement("div");
    render(form.computeLabel(section("_reset")!), host);
    host.querySelector<HTMLElement>("ha-button")!.click();
    await editor.updateComplete;
    expect(changes[0]).toMatchObject({ ...base, ...door });
    const manual = await mount(hass, external);
    await manual.change({ live_entity: "camera.live" });
    expect(manual.changes[0]).toMatchObject({ ...base, ...door });
  });

  it("blocks even a stale reset button during an outage and recovers without emitting changes", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.rtsp", "generic", "m", true);
    const { form, editor, changes, section } = await mount(hass);
    const host = document.createElement("div");
    render(form.computeLabel(section("_reset")!), host);
    hass.states["camera.live"]!.state = "unavailable";
    host.querySelector<HTMLElement>("ha-button")!.click();
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(section("_reset")).toBeUndefined();
    expect(section("sources")?.title).toBe("Kameraquellen · Einstellungen prüfen");
    expect(section("sources")?.expanded).toBe(true);
    hass.states["camera.live"]!.state = "idle";
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(section("_reset")).toBeDefined();
    expect(form.data.live_entity).toBe("camera.live");
    expect(changes).toHaveLength(0);
  });

  it("keeps Talk preferences and allows switching the implicit RTSP still", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.rtsp", "generic", "m", true);
    const { form, changes, change, section } = await mount(hass, {
      ...base, live_entity: "camera.rtsp", two_way_audio: true, talkback_provider: "home_assistant",
    });
    expect(section("features")?.schema?.map(f => f.name)).toEqual(["_listen_only", "show_snapshot_button"]);
    expect(section("sources")?.title).toBe("Kameraquellen · Ring + RTSP");
    expect(form.data._snapshot).toBe("camera.rtsp");
    await change({ _snapshot: "camera.photo" });
    expect(changes[0]).toMatchObject({ snapshot_entity: "camera.photo", live_entity: "camera.rtsp",
      two_way_audio: true, talkback_provider: "home_assistant" });
    await change({ _snapshot: "camera.rtsp" });
    expect(changes[1]).not.toHaveProperty("snapshot_entity");
    await change({ _live: "camera.live" });
    expect(section("features")?.schema?.map(f => f.name)).toContain("talkback_provider");
    expect(changes[2]).toMatchObject({ ...base, two_way_audio: true, talkback_provider: "home_assistant" });
  });

  it("allows a manually mapped RTSP stream to use the matched MQTT snapshot", async () => {
    const { hass, mqtt, add } = household();
    mqtt();
    add("camera.external", "generic", "outside", true);
    const { form, change, changes } = await mount(hass, {
      recording_entity: "select.events", live_entity: "camera.external",
    });
    expect(form.data._snapshot).toBe("camera.external");
    await change({ _snapshot: "camera.photo" });
    expect(changes[0]).toMatchObject({ snapshot_entity: "camera.photo", live_entity: "camera.external" });
  });

  it("keeps a custom activity sensor across save, reopen and provider changes", async () => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("sensor.custom", "template", "external");
    add("binary_sensor.motion", "mqtt", "m").attributes.lastMotionTime = "1";
    const first = await mount(hass, { ...base, last_activity_entity: "sensor.custom" });
    await first.change({ _recordings: "select.events" });
    expect(first.changes[0]).toMatchObject({ recording_entity: "select.events", last_activity_entity: "sensor.custom" });
    first.editor.remove();
    const second = await mount(hass, first.changes[0]!);
    await second.change({ _recordings: "camera.clip" });
    expect(second.changes[0]).toMatchObject({ ...base, last_activity_entity: "sensor.custom" });
  });

  it("never restores a stale preview over a deliberate edit", async () => {
    const { hass, ring, mqtt } = household();
    ring();
    mqtt();
    const { change, changes } = await mount(hass, { ...base, preview_source: "newest", snapshot_entity: "camera.photo" });
    await change({ _recordings: "select.events" });
    await change({ preview_source: "live" });
    await change({ _recordings: "camera.clip" });
    expect(changes.at(-1)).toMatchObject({ ...base, preview_source: "live" });
  });

  it("indicates the temporary manual snapshot fallback even without a snapshot poster", async () => {
    const { hass, ring, mqtt } = household();
    ring();
    mqtt();
    hass.language = "en";
    hass.states["camera.photo"]!.state = "unavailable";
    const { editor, form, section, changes } = await mount(hass, { ...base, snapshot_entity: "camera.photo" });
    expect(editor.shadowRoot!.textContent).toContain("Manual snapshots temporarily use the live camera.");
    expect(section("sources")?.title).toBe("Camera sources · Ring + Ring-MQTT");
    expect(form.data._snapshot).toBe("camera.photo");
    expect(section("_reset")).toBeUndefined();
    hass.states["camera.photo"]!.state = "idle";
    editor.hass = { ...hass };
    await editor.updateComplete;
    expect(editor.shadowRoot!.textContent).not.toContain("temporarily");
    expect(changes).toHaveLength(0);
  });

  it.each(["camera.live", "camera.photo", "camera.rtsp"])("rejects %s as a recording without saving", async id => {
    const { hass, ring, mqtt, add } = household();
    ring();
    mqtt();
    add("camera.rtsp", "generic", "m", true);
    const { editor, changes, change, section } = await mount(hass);
    await change({ recording_entity: id });
    expect(changes).toHaveLength(0);
    expect(section("sources")?.expanded).toBe(true);
    expect(editor.shadowRoot!.textContent).toContain("Ring-MQTT Event Select");
    await change({ recording_entity: "camera.clip" });
    expect(changes[0]).toMatchObject(base);
  });

  it("recognizes an MQTT-only setup and keeps valid custom recording URLs available", async () => {
    const { hass, mqtt, add } = household();
    mqtt();
    add("camera.rtsp", "generic", "m", true);
    add("camera.custom", "custom", "m").attributes.video_url = "https://example.test/recording";
    const { section, change, changes } = await mount(hass, {
      recording_entity: "select.events", live_entity: "camera.rtsp", snapshot_entity: "camera.photo",
    });
    expect(section("sources")?.title).toBe("Kameraquellen · Ring-MQTT");
    await change({ recording_entity: "camera.custom" });
    expect(changes[0]).toMatchObject({ recording_entity: "camera.custom" });
    expect(section("sources")?.title).toBe("Kameraquellen · Benutzerdefiniert");
  });

  it("keeps an ambiguous pairing local until confirmed and allows cancellation", async () => {
    const { hass, ring, add } = household();
    ring();
    add("camera.duplicate", "ring", "r", true);
    const { editor, changes, change, section } = await mount(hass);
    expect(physicalCameras(hass, cameraChoices(hass))[0]?.ringLive ?? "").toBe("");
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
