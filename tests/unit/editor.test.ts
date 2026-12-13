import { describe, expect, it, vi } from "vitest";
import "../../src/ring-view-editor";
import type {
  ConfigFormSchema,
  HassEntity,
  HomeAssistant,
  RingViewConfig,
} from "../../src/types";

const entity = (id: string, supportedFeatures: number): HassEntity => ({
  entity_id: id,
  state: "idle",
  attributes: {
    friendly_name: id,
    entity_picture: "/camera.jpg",
    supported_features: supportedFeatures,
  },
});

const hass: HomeAssistant = {
  entities: {
    "camera.recording": {
      entity_id: "camera.recording",
      platform: "ring",
    },
    "camera.live": { entity_id: "camera.live", platform: "ring" },
    "camera.snapshot": { entity_id: "camera.snapshot", platform: "mqtt" },
    "select.front_door_events": {
      entity_id: "select.front_door_events",
      platform: "mqtt",
      unique_id: "front-door_event_select",
      original_name: "Event Select",
    },
    "camera.mqtt_live": {
      entity_id: "camera.mqtt_live",
      platform: "generic",
    },
    "sensor.front_door_last_activity": {
      entity_id: "sensor.front_door_last_activity",
      platform: "template",
    },
    "lock.front_door": { entity_id: "lock.front_door", platform: "nuki" },
    "binary_sensor.front_door_contact": {
      entity_id: "binary_sensor.front_door_contact",
      platform: "nuki",
    },
  },
  states: {
    "camera.recording": entity("camera.recording", 0),
    "camera.live": entity("camera.live", 2),
    "camera.snapshot": entity("camera.snapshot", 0),
    "select.front_door_events": {
      entity_id: "select.front_door_events",
      state: "Ding 1",
      attributes: {
        recordingUrl: "https://example.test/event.mp4",
        eventId: "event-1",
      },
    },
    "camera.mqtt_live": entity("camera.mqtt_live", 2),
    "sensor.front_door_last_activity": {
      ...entity("sensor.front_door_last_activity", 0),
      state: "2026-09-12T10:15:30Z",
      attributes: {
        friendly_name: "Front Door Last Activity",
        device_class: "timestamp",
      },
    },
    "lock.front_door": {
      ...entity("lock.front_door", 1),
      state: "locked",
    },
    "binary_sensor.front_door_contact": {
      ...entity("binary_sensor.front_door_contact", 0),
      state: "off",
      attributes: {
        friendly_name: "Front Door Contact",
        device_class: "door",
      },
    },
  },
  hassUrl: (path = "") => path,
  callWS: async () => ({}) as never,
};

describe("visual editor", () => {
  it("shows automatic recording selection only for Ring-MQTT", async () => {
    const schemas: ConfigFormSchema[][] = [];
    const profiles = [
      {
        recording_entity: "camera.recording",
        live_entity: "camera.live",
      },
      {
        recording_entity: "select.front_door_events",
        live_entity: "camera.mqtt_live",
      },
    ];
    for (const profile of profiles) {
      const editor = document.createElement("ring-view-editor");
      editor.hass = hass;
      editor.setConfig({
        ...profile,
        snapshot_entity: "camera.snapshot",
        doorbell_entity: "binary_sensor.front_door_contact",
        last_activity_entity: "sensor.front_door_last_activity",
        show_snapshot_button: true,
      });
      document.body.append(editor);
      await editor.updateComplete;
      const form = editor.shadowRoot?.querySelector("ha-form") as
        | (HTMLElement & { schema?: ConfigFormSchema[] })
        | null;
      schemas.push(form?.schema ?? []);
      editor.remove();
    }

    expect(schemas[0]?.some((field) => field.name === "recording_selection"))
      .toBe(false);
    const recordingSelection = schemas[1]?.find(
      (field) => field.name === "recording_selection",
    );
    expect(recordingSelection?.selector).toMatchObject({
      select: {
        options: [
          { value: "newest", label: "Newest event (automatic)" },
          { value: "selected", label: "Selected event (manual)" },
        ],
      },
    });
    expect(schemas[1]?.filter((field) => field.name !== "recording_selection"))
      .toEqual(schemas[0]);
  });

  it("emits the compact flat configuration and removes obsolete options", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      preview: { source: "live" },
      show_mode_icon: true,
    } as never);
    const listener = vi.fn();
    editor.addEventListener("config-changed", listener);
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector<HTMLElement>("ha-form");
    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            show_name: true,
            name: "Entrance",
            last_activity_entity: "sensor.front_door_last_activity",
            show_action_button_labels: false,
            show_pip_button: false,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;

    expect(listener).toHaveBeenCalledTimes(1);
    const event = listener.mock.calls[0]?.[0] as CustomEvent<{
      config: RingViewConfig;
    }>;
    expect(event.detail.config).toMatchObject({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      name: "Entrance",
      show_name: true,
      last_activity_entity: "sensor.front_door_last_activity",
      show_action_button_labels: false,
      default_mode: "last_recording",
      show_pip_button: false,
      remember_last_mode: false,
      autoplay_recording: true,
      recording_muted: false,
      live_muted: false,
      two_way_audio: false,
      dashboard_behavior: "open_viewer",
      dashboard_start: "on_demand",
      dashboard_recording_muted: true,
      dashboard_live_muted: true,
      preview_source: "last_recording",
      preview_fallback: "last_recording",
      aspect_ratio: "auto",
      fit_mode: "contain",
    });
    expect(event.detail.config).not.toHaveProperty("preview");
    expect(event.detail.config).not.toHaveProperty("show_mode_icon");
  });

  it("shows a capability warning for a non-streaming live entity", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = {
      ...hass,
      states: {
        ...hass.states,
        "camera.live": entity("camera.live", 0),
      },
    };
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;
    expect(editor.shadowRoot?.textContent).toContain(
      "does not advertise camera streaming support",
    );
    expect(editor.shadowRoot?.querySelector("ha-alert")).not.toBeNull();
  });

  it("warns when talkback is forced to Ring View for a non-Ring live camera", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = {
      ...hass,
      entities: {
        ...hass.entities,
        "camera.live": { entity_id: "camera.live", platform: "generic" },
      },
    };
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      two_way_audio: true,
      talkback_provider: "ring_view",
    });
    document.body.append(editor);
    await editor.updateComplete;

    expect(editor.shadowRoot?.textContent).toContain(
      "Two-way audio requires the official Ring Live view camera",
    );
  });

  it("groups related settings in six compact native expandable sections", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;

    const forms = editor.shadowRoot?.querySelectorAll<HTMLElement>("ha-form");
    expect(forms).toHaveLength(1);
    expect(editor.shadowRoot?.querySelector(".preview-card")).toBeNull();
    expect(editor.shadowRoot?.querySelector(".settings-group")).toBeNull();

    const schema = (forms?.[0] as HTMLElement & { schema?: ConfigFormSchema[] }).schema ?? [];
    expect(schema.slice(0, 2).map((field) => field.name)).toEqual([
      "recording_entity",
      "live_entity",
    ]);
    expect(schema[0]?.selector).toEqual({
      entity: {
        filter: [{ domain: "camera" }, { domain: "select" }],
      },
    });
    expect(
      schema.filter((field) => field.type === "expandable").map((field) => ({
        name: field.name,
        flatten: field.flatten,
        icon: Boolean(field.iconPath),
      })),
    ).toEqual([
      { name: "dashboard_preview", flatten: true, icon: true },
      { name: "viewer_behavior", flatten: true, icon: true },
      { name: "snapshots", flatten: true, icon: true },
      { name: "doorbell_features", flatten: true, icon: true },
      { name: "door_access", flatten: true, icon: true },
      { name: "card_appearance", flatten: true, icon: true },
    ]);
  });

  it("orders adaptive and non-cropping appearance choices first", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & { schema?: ConfigFormSchema[] })
      | null;
    const appearanceGrid = form?.schema
      ?.find((field) => field.name === "card_appearance")
      ?.schema?.find((field) => field.type === "grid");
    const optionsFor = (name: string) => {
      const selector = appearanceGrid?.schema?.find(
        (field) => field.name === name,
      )?.selector as
        | { select?: { options?: Array<{ value: string; label: string }> } }
        | undefined;
      return selector?.select?.options;
    };

    expect(optionsFor("aspect_ratio")).toEqual([
      { value: "auto", label: "Automatic" },
      { value: "16:9", label: "Widescreen (16:9)" },
      { value: "4:3", label: "Standard (4:3)" },
      { value: "1:1", label: "Square (1:1)" },
    ]);
    expect(optionsFor("fit_mode")).toEqual([
      { value: "contain", label: "Fit entire image" },
      { value: "cover", label: "Crop to fill" },
    ]);
  });

  it("reveals only the save folder when manual snapshots are enabled", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & {
          schema?: ConfigFormSchema[];
          computeHelper?: (schema: ConfigFormSchema) => string | undefined;
        })
      | null;
    const snapshotFields = () =>
      form?.schema
        ?.find((field) => field.name === "snapshots")
        ?.schema?.map((field) => field.name);

    expect(snapshotFields()).toEqual(["snapshot_entity", "show_snapshot_button"]);
    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            show_snapshot_button: true,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    expect(snapshotFields()).toEqual([
      "snapshot_entity",
      "show_snapshot_button",
      "snapshot_directory",
    ]);
    expect(form?.computeHelper?.({ name: "snapshot_directory" })).toBeUndefined();

    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      show_snapshot_button: true,
      snapshot_directory: "/config/www/ring-view",
    });
    await editor.updateComplete;
    expect(form?.computeHelper?.({ name: "snapshot_directory" })).toContain(
      "publicly accessible",
    );
  });

  it("keeps the snapshot source in one section and marks it required when needed", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & { schema?: ConfigFormSchema[] })
      | null;
    const previewFields = () =>
      form?.schema
        ?.find((field) => field.name === "dashboard_preview")
        ?.schema?.map((field) => ({
          name: field.name,
          required: field.required ?? false,
        }));
    const snapshotField = () => form?.schema
      ?.find((field) => field.name === "snapshots")
      ?.schema?.find((field) => field.name === "snapshot_entity");

    expect(previewFields()).toEqual([
      { name: "dashboard_behavior", required: true },
      { name: "preview_source", required: true },
    ]);
    expect(snapshotField()?.required).toBe(false);

    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            preview_source: "snapshot",
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    expect(previewFields()).toEqual([
      { name: "dashboard_behavior", required: true },
      { name: "preview_source", required: true },
    ]);
    expect(snapshotField()?.required).toBe(true);

    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            preview_source: "newest",
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    expect(previewFields()).toEqual([
      { name: "dashboard_behavior", required: true },
      { name: "preview_source", required: true },
      { name: "preview_fallback", required: true },
    ]);
    expect(snapshotField()?.required).toBe(true);
  });

  it("updates French labels, help and selector choices when the language changes", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = { ...hass, language: "en" };
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;
    const form = editor.shadowRoot!.querySelector("ha-form") as HTMLElement & {
      schema: ConfigFormSchema[];
      computeLabel: (schema: ConfigFormSchema) => string;
      computeHelper: (schema: ConfigFormSchema) => string;
    };
    expect(form.computeLabel({ name: "recording_entity" })).toBe("Recording source");
    editor.hass = { ...hass, language: "fr-CH" };
    await editor.updateComplete;
    expect(form.computeLabel({ name: "recording_entity" })).toBe("Source des enregistrements");
    expect(form.computeLabel({ name: "name" })).toBe("Nom de la caméra (facultatif)");
    expect(form.computeHelper({ name: "door_hold_to_activate" })).toContain("1,6 seconde");
    const mode = form.schema.find((field) => field.name === "viewer_behavior")
      ?.schema?.find((field) => field.name === "default_mode");
    expect(mode?.selector).toMatchObject({
      select: {
        options: [
          { value: "last_recording", label: "Dernier enregistrement" },
          { value: "live", label: "Direct" },
        ],
      },
    });
    editor.remove();
  });

  it("localizes native form labels, help, and options from the Home Assistant language", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = {
      ...hass,
      language: "de-DE",
      locale: { language: "de-DE" },
    };
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
    });
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & {
          schema?: ConfigFormSchema[];
          computeLabel?: (schema: ConfigFormSchema) => string | undefined;
          computeHelper?: (schema: ConfigFormSchema) => string | undefined;
        })
      | null;
    expect(form?.computeLabel?.({ name: "recording_entity" })).toBe(
      "Aufnahmequelle",
    );
    expect(form?.computeLabel?.({ name: "viewer_behavior" })).toBe(
      "Vollbildansicht",
    );
    expect(form?.computeLabel?.({ name: "snapshot_entity" })).toBe(
      "Kamera für Geräte-Schnappschuss (optional)",
    );
    expect(form?.computeLabel?.({ name: "snapshots" })).toBe("Schnappschüsse");
    expect(form?.computeLabel?.({ name: "name" })).toBe("Kameraname (optional)");
    expect(form?.computeLabel?.({ name: "show_name" })).toBe(
      "Kameranamen anzeigen",
    );
    expect(form?.computeLabel?.({ name: "last_activity_entity" })).toBe(
      "Zeitstempel der letzten Aktivität (optional)",
    );
    expect(form?.computeLabel?.({ name: "show_action_button_labels" })).toBe(
      "Text auf Sprech- und Türtasten anzeigen",
    );
    expect(form?.computeLabel?.({ name: "show_pip_button" })).toBe("Bild-in-Bild-Schaltfläche anzeigen");
    expect(form?.computeHelper?.({ name: "show_pip_button" })).toContain("schwebenden Fenster");
    expect(form?.computeLabel?.({ name: "dashboard_preview" })).toBe(
      "Dashboard-Karte",
    );
    expect(form?.computeLabel?.({ name: "door_access" })).toBe("Türzugang");
    expect(form?.computeLabel?.({ name: "door_contact_entity" })).toBe(
      "Türkontaktsensor (optional)",
    );
    expect(form?.computeHelper?.({ name: "live_muted" })).toContain(
      "mit Ton zu starten",
    );
    expect(form?.computeHelper?.({ name: "recording_muted" })).toContain(
      "um mit Ton zu starten",
    );
    expect(form?.computeHelper?.({ name: "last_activity_entity" })).toContain(
      "bei sichtbarem Kameranamen darunter",
    );
    expect(
      form?.computeHelper?.({ name: "show_action_button_labels" }),
    ).toContain("Dashboard-Karte und in der Vollbildansicht");

    const viewerBehavior = form?.schema?.find(
      (field) => field.name === "viewer_behavior",
    );
    const defaultMode = viewerBehavior?.schema?.find(
      (field) => field.name === "default_mode",
    );
    expect(viewerBehavior?.schema?.map((field) => field.name)).toEqual([
      "default_mode",
      "remember_last_mode",
      "autoplay_recording",
      "recording_muted",
      "live_muted",
      "two_way_audio",
    ]);
    const doorbellFeatures = form?.schema?.find(
      (field) => field.name === "doorbell_features",
    );
    expect(form?.computeLabel?.({ name: "doorbell_features" })).toBe(
      "Türklingelfunktionen",
    );
    expect(form?.computeLabel?.({ name: "two_way_audio" })).toBe(
      "Zwei-Wege-Audio aktivieren",
    );
    expect(doorbellFeatures?.schema?.map((field) => field.name)).toEqual([
      "doorbell_entity",
    ]);
    expect(doorbellFeatures?.schema?.[0]?.selector).toEqual({
      entity: {
        filter: [
          { domain: "event", device_class: "doorbell" },
          { domain: "binary_sensor" },
        ],
      },
    });
    const doorAccess = form?.schema?.find(
      (field) => field.name === "door_access",
    );
    expect(doorAccess?.schema?.map((field) => field.name)).toEqual([
      "door_entity",
    ]);
    expect(defaultMode?.selector).toMatchObject({
      select: {
        options: [
          { value: "last_recording", label: "Letzte Aufnahme" },
          { value: "live", label: "Live" },
        ],
      },
    });

    const cardAppearance = form?.schema?.find(
      (field) => field.name === "card_appearance",
    );
    expect(cardAppearance?.schema?.map((field) => field.name)).toEqual([
      "show_name",
      "name",
      "last_activity_entity",
      "show_action_button_labels",
      "show_pip_button",
      "",
    ]);
    expect(
      cardAppearance?.schema?.find(
        (field) => field.name === "last_activity_entity",
      )?.selector,
    ).toEqual({
      entity: {
        filter: [
          { domain: "sensor" },
          { domain: "event" },
          { domain: "input_datetime" },
          { domain: "binary_sensor" },
        ],
      },
    });
    const dashboardPreview = form?.schema?.find(
      (field) => field.name === "dashboard_preview",
    );
    expect(dashboardPreview?.schema?.map((field) => field.name)).toEqual([
      "dashboard_behavior",
      "preview_source",
    ]);
    const previewSource = dashboardPreview?.schema?.find(
      (field) => field.name === "preview_source",
    );
    expect(previewSource?.selector).toMatchObject({
      select: {
        options: [
          { value: "last_recording", label: "Standbild der letzten Aufnahme" },
          { value: "live", label: "Standbild der Live-Kamera" },
          { value: "default", label: "Der Startansicht folgen" },
          { value: "snapshot", label: "Geräte-Schnappschuss" },
          {
            value: "newest",
            label: "Neuester Schnappschuss oder Aufnahme",
          },
        ],
      },
    });
  });

  it("reveals only the controls relevant to an interactive dashboard", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      door_entity: "lock.front_door",
      dashboard_behavior: "interactive",
    });
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & { schema?: ConfigFormSchema[] })
      | null;
    expect(
      form?.schema
        ?.find((field) => field.name === "dashboard_preview")
        ?.schema?.map((field) => field.name),
    ).toEqual([
      "dashboard_behavior",
      "dashboard_start",
      "dashboard_recording_muted",
      "dashboard_live_muted",
    ]);
    expect(
      form?.schema
        ?.find((field) => field.name === "door_access")
        ?.schema?.map((field) => field.name),
    ).toEqual([
      "door_entity",
      "door_contact_entity",
      "door_action",
      "door_control_visibility",
      "door_hold_to_activate",
      "door_control_location",
    ]);
  });

  it("keeps the expanded title editable when the dashboard name is hidden", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      name: "Entrance",
      show_name: false,
    });
    const listener = vi.fn();
    editor.addEventListener("config-changed", listener);
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & { schema?: ConfigFormSchema[] })
      | null;
    const appearanceFields = () => form?.schema
      ?.find((field) => field.name === "card_appearance")
      ?.schema?.map((field) => field.name);

    expect(appearanceFields()).toEqual([
      "show_name",
      "name",
      "last_activity_entity",
      "show_action_button_labels",
      "show_pip_button",
      "",
    ]);

    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            show_name: true,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;

    expect(appearanceFields()).toEqual([
      "show_name",
      "name",
      "last_activity_entity",
      "show_action_button_labels",
      "show_pip_button",
      "",
    ]);
    const enabledEvent = listener.mock.calls.at(-1)?.[0] as CustomEvent<{
      config: RingViewConfig;
    }>;
    expect(enabledEvent.detail.config.name).toBe("Entrance");

    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            show_name: false,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;

    expect(appearanceFields()).toEqual([
      "show_name",
      "name",
      "last_activity_entity",
      "show_action_button_labels",
      "show_pip_button",
      "",
    ]);
    const disabledEvent = listener.mock.calls.at(-1)?.[0] as CustomEvent<{
      config: RingViewConfig;
    }>;
    expect(disabledEvent.detail.config.name).toBe("Entrance");
  });

  it("progressively reveals the logical door-access controls", async () => {
    const editor = document.createElement("ring-view-editor");
    editor.hass = hass;
    editor.setConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      door_entity: "lock.front_door",
      two_way_audio: true,
    });
    document.body.append(editor);
    await editor.updateComplete;

    const form = editor.shadowRoot?.querySelector("ha-form") as
      | (HTMLElement & { schema?: ConfigFormSchema[] })
      | null;
    const names = () => form?.schema
      ?.find((field) => field.name === "door_access")
      ?.schema?.map((field) => field.name);
    expect(names()).toEqual([
      "door_entity",
      "door_contact_entity",
      "door_action",
      "door_control_visibility",
      "door_hold_to_activate",
    ]);
    const contactField = form?.schema
      ?.find((field) => field.name === "door_access")
      ?.schema?.find((field) => field.name === "door_contact_entity");
    expect(contactField?.required).not.toBe(true);
    expect(contactField?.selector).toEqual({
      entity: { domain: "binary_sensor" },
    });

    form?.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: {
          value: {
            recording_entity: "camera.recording",
            live_entity: "camera.live",
            door_entity: "",
            two_way_audio: true,
          },
        },
        bubbles: true,
        composed: true,
      }),
    );
    await editor.updateComplete;
    expect(names()).toEqual(["door_entity"]);
  });
});
