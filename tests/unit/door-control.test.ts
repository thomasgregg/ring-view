import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mdiAlertCircleOutline, mdiDoorClosed, mdiDoorOpen } from "@mdi/js";
import "../../src/ring-view-dialog";
import { normalizeConfig } from "../../src/config";
import type {
  CameraMode,
  DoorAction,
  DoorControlLocation,
  DoorControlVisibility,
  HomeAssistant,
} from "../../src/types";

function dispatchPointer(
  target: Element,
  type: "pointerdown" | "pointerup" | "pointercancel",
  pointerId = 1,
): void {
  const event = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
  Object.defineProperties(event, {
    button: { value: 0 },
    isPrimary: { value: true },
    pointerId: { value: pointerId },
  });
  target.dispatchEvent(event);
}

async function mount({
  mode = "live",
  inline = false,
  controls = true,
  location,
  visibility = "live_only",
  action = "open",
  hold = true,
  doorState = "locked",
  features = 1,
  configureContact = false,
  contactState = "off",
  showLabels = true,
}: {
  mode?: CameraMode;
  inline?: boolean;
  controls?: boolean;
  location?: DoorControlLocation;
  visibility?: DoorControlVisibility;
  action?: DoorAction;
  hold?: boolean;
  doorState?: string;
  features?: number;
  configureContact?: boolean;
  contactState?: string;
  showLabels?: boolean;
} = {}) {
  const callService = vi.fn(async () => undefined);
  const hass: HomeAssistant = {
    states: {
      "camera.live": {
        entity_id: "camera.live",
        state: "idle",
        attributes: { supported_features: 2, entity_picture: "/live.jpg" },
      },
      "camera.recording": {
        entity_id: "camera.recording",
        state: "idle",
        attributes: { entity_picture: "/recording.jpg" },
      },
      "lock.front_door": {
        entity_id: "lock.front_door",
        state: doorState,
        attributes: { friendly_name: "Front Door", supported_features: features },
      },
      "binary_sensor.front_door_contact": {
        entity_id: "binary_sensor.front_door_contact",
        state: contactState,
        attributes: { friendly_name: "Front Door Contact", device_class: "door" },
      },
    },
    hassUrl: (path = "") => path,
    callWS: async () => ({}) as never,
    callService,
  };
  const dialog = document.createElement("ring-view-dialog");
  dialog.hass = hass;
  document.body.append(dialog);
  const params = {
    mode,
    config: normalizeConfig({
      recording_entity: "camera.recording",
      live_entity: "camera.live",
      door_entity: "lock.front_door",
      door_contact_entity: configureContact
        ? "binary_sensor.front_door_contact"
        : undefined,
      door_action: action,
      dashboard_controls: controls,
      door_control_location: location,
      door_control_visibility: visibility,
      door_hold_to_activate: hold,
      show_action_button_labels: showLabels,
    }),
  };
  if (inline) dialog.showInline({ ...params, start: "on_demand" });
  else dialog.showDialog(params);
  await vi.advanceTimersByTimeAsync(0);
  if (!inline && mode === "live") {
    Object.assign(dialog, { mediaStatus: "ready" });
    await dialog.updateComplete;
  }
  return { dialog, hass, callService };
}

describe("door control", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("blocks repeated commands across viewers, including after closing the first one", async () => {
    const first = await mount({ hold: false });
    const second = await mount({ hold: false });
    second.dialog.hass = { ...first.hass };
    first.callService.mockImplementationOnce(() => new Promise<undefined>(() => {}));
    const button = (d: typeof first.dialog) => d.shadowRoot!.querySelector<HTMLButtonElement>(".door-action")!;
    button(first.dialog).click();
    first.dialog.close();
    await second.dialog.updateComplete;
    expect(button(second.dialog).disabled).toBe(true);
    button(second.dialog).click();
    expect(first.callService).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_001);
    expect(button(second.dialog).disabled).toBe(false);
  });

  it("requires connected live video in fullscreen too", async () => {
    const { dialog, callService } = await mount({ hold: false });
    Object.assign(dialog, { mediaStatus: "error" });
    await dialog.updateComplete;
    const button = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".door-action")!;
    expect(button.disabled).toBe(true);
    button.click();
    expect(callService).not.toHaveBeenCalled();
  });

  it("uses a cancellable hold and calls lock.open exactly once", async () => {
    const { dialog, callService } = await mount();
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.textContent?.trim()).toBe("Open");
    expect(button?.getAttribute("aria-label")).toBe("Hold to open");
    expect(button?.title).toBe("Hold to open");

    dispatchPointer(button!, "pointerdown");
    await vi.advanceTimersByTimeAsync(1_599);
    dispatchPointer(button!, "pointerup");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(callService).not.toHaveBeenCalled();

    dispatchPointer(button!, "pointerdown", 2);
    await vi.advanceTimersByTimeAsync(1_600);
    expect(callService).toHaveBeenCalledTimes(1);
    expect(callService).toHaveBeenCalledWith("lock", "open", {
      entity_id: "lock.front_door",
    });
    expect(dialog.shadowRoot?.textContent).toContain("Open command sent");

    dispatchPointer(button!, "pointerup", 2);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(callService).toHaveBeenCalledTimes(1);
  });

  it("keeps icon-only door actions labelled, discoverable, and operable", async () => {
    const { dialog, callService } = await mount({
      action: "unlock",
      configureContact: true,
      contactState: "unavailable",
      showLabels: false,
    });
    const dock = dialog.shadowRoot?.querySelector(".visitor-action-dock");
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");

    expect(dock?.classList.contains("icon-only")).toBe(true);
    expect(button?.querySelector(".door-action-copy")).toBeNull();
    expect(button?.textContent?.trim()).toBe("");
    expect(button?.getAttribute("aria-label")).toBe(
      "Hold to unlock. Status unknown",
    );
    expect(button?.title).toBe("Hold to unlock. Status unknown");
    expect(button?.querySelector("path")?.getAttribute("d"))
      .toBe(mdiAlertCircleOutline);

    dispatchPointer(button!, "pointerdown");
    await vi.advanceTimersByTimeAsync(1_600);
    expect(callService).toHaveBeenCalledWith("lock", "unlock", {
      entity_id: "lock.front_door",
    });
    await dialog.updateComplete;
    expect(button?.getAttribute("aria-label")).toBe(
      "Unlock command sent. Status unknown",
    );
    expect(button?.title).toBe("Unlock command sent. Status unknown");
    expect(button?.querySelector(".door-action-copy")).toBeNull();
  });

  it("cancels a nearly complete hold when the pointer is cancelled", async () => {
    const { dialog, callService } = await mount();
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");

    dispatchPointer(button!, "pointerdown");
    await vi.advanceTimersByTimeAsync(1_599);
    dispatchPointer(button!, "pointercancel");
    await vi.advanceTimersByTimeAsync(2_000);

    expect(callService).not.toHaveBeenCalled();
    expect(button?.classList.contains("holding")).toBe(false);
  });

  it("keeps a short visible label without implying a hold for single-tap open", async () => {
    const { dialog } = await mount({ hold: false });
    const button = dialog.shadowRoot!.querySelector<HTMLButtonElement>(".door-action")!;
    expect(button.textContent?.trim()).toBe("Open");
    expect(button.title).toBe("Open door");
    expect(button.getAttribute("aria-label")).toBe("Open door");
  });

  it("can use an immediate single-tap unlock action", async () => {
    const { dialog, callService } = await mount({ action: "unlock", hold: false });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.textContent).toContain("Unlock");
    button?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(callService).toHaveBeenCalledWith("lock", "unlock", {
      entity_id: "lock.front_door",
    });
  });

  it("ignores an unconfigured contact sensor", async () => {
    const { dialog } = await mount({ action: "open", contactState: "on" });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.disabled).toBe(false);
    expect(button?.textContent?.trim()).toBe("Open");
    expect(button?.getAttribute("aria-label")).toBe("Hold to open");
    expect(button?.title).toBe("Hold to open");
    expect(button?.textContent).not.toContain("Door open");
    expect(button?.querySelector("path")?.getAttribute("d")).toBe(mdiDoorOpen);
  });

  it("turns the configured action into Door open when the contact is open", async () => {
    const { dialog, callService } = await mount({
      action: "open",
      configureContact: true,
      contactState: "on",
    });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain("Door open");
    expect(button?.classList.contains("contact-open")).toBe(true);
    expect(button?.querySelector("path")?.getAttribute("d")).toBe(mdiDoorOpen);
    button?.click();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(callService).not.toHaveBeenCalled();
  });

  it("keeps the configured action available while the contact is closed", async () => {
    const { dialog } = await mount({
      action: "open",
      configureContact: true,
      contactState: "off",
    });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.disabled).toBe(false);
    expect(button?.textContent?.trim()).toBe("Open");
    expect(button?.getAttribute("aria-label")).toBe("Hold to open");
    expect(button?.title).toBe("Hold to open");
    expect(button?.querySelector("path")?.getAttribute("d")).toBe(mdiDoorClosed);
  });

  it("keeps the action available and marks an unknown contact state", async () => {
    const { dialog } = await mount({
      action: "unlock",
      configureContact: true,
      contactState: "unavailable",
    });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.disabled).toBe(false);
    expect(button?.querySelector(".door-action-copy > span")?.textContent).toBe("Unlock");
    expect(button?.title).toBe("Hold to unlock. Status unknown");
    expect(button?.textContent).toContain("Status unknown");
    expect(button?.querySelector("path")?.getAttribute("d"))
      .toBe(mdiAlertCircleOutline);
  });

  it("updates the action immediately when the contact opens", async () => {
    const { dialog, hass } = await mount({
      action: "open",
      configureContact: true,
      contactState: "off",
    });
    const entityId = "binary_sensor.front_door_contact";
    dialog.hass = {
      ...hass,
      states: {
        ...hass.states,
        [entityId]: { ...hass.states[entityId]!, state: "on" },
      },
    };
    await dialog.updateComplete;

    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain("Door open");
  });

  it("shows a concise service error and keeps the action retryable", async () => {
    const { dialog, callService } = await mount({ action: "unlock", hold: false });
    callService.mockRejectedValueOnce(new Error("service failed"));
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");

    button?.click();
    await vi.advanceTimersByTimeAsync(0);
    await dialog.updateComplete;

    const feedback = dialog.shadowRoot?.querySelector(
      ".status-note[data-source=door] span",
    );
    expect(feedback?.textContent).toContain("unlock the door");
    expect(feedback?.parentElement?.getAttribute("role")).toBe("alert");
    expect(dialog.shadowRoot?.querySelector(".door-feedback")).toBeNull();
    expect(button?.getAttribute("aria-describedby")).toBe(
      "ring-view-door-feedback",
    );
    expect(button?.disabled).toBe(false);

    button?.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(callService).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["viewer_only", false, true],
    ["dashboard_only", true, false],
    ["dashboard_and_viewer", true, true],
  ] as const)("limits %s to the requested surfaces", async (location, dashboard, fullscreen) => {
    for (const inline of [false, true]) {
      const { dialog, callService } = await mount({
        location, inline, visibility: "all_views", mode: "last_recording",
      });
      expect(Boolean(dialog.shadowRoot?.querySelector(".door-action"))).toBe(inline ? dashboard : fullscreen);
      expect(callService).not.toHaveBeenCalled();
      dialog.close();
    }
  });

  it("never moves dashboard-only actions into fullscreen when controls are hidden", async () => {
    for (const inline of [false, true]) {
      const { dialog } = await mount({
        location: "dashboard_only", controls: false, inline, visibility: "all_views",
      });
      expect(dialog.shadowRoot?.querySelector(".door-action")).toBeNull();
      dialog.close();
    }
  });

  it("keeps the live-only restriction with dashboard-only placement", async () => {
    const { dialog } = await mount({ location: "dashboard_only", inline: true, mode: "last_recording" });
    expect(dialog.shadowRoot?.querySelector(".door-action")).toBeNull();
  });

  it("defaults to Live only but can remain visible over recordings", async () => {
    const liveOnly = await mount({ mode: "last_recording" });
    expect(liveOnly.dialog.shadowRoot?.querySelector(".door-action")).toBeNull();
    liveOnly.dialog.close();

    const allViews = await mount({
      mode: "last_recording",
      visibility: "all_views",
    });
    expect(allViews.dialog.shadowRoot?.querySelector(".door-action")).not.toBeNull();
  });

  it.each([
    { state: "unavailable", features: 1, label: "Door unavailable" },
    { state: "jammed", features: 1, label: "Lock jammed" },
    { state: "locked", features: 0, label: "Open unsupported" },
    { state: "open", features: 1, label: "Door opened" },
  ])("disables unsafe actions for $state", async ({ state, features, label }) => {
    const { dialog, callService } = await mount({ doorState: state, features });
    const button = dialog.shadowRoot?.querySelector<HTMLButtonElement>(".door-action");
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain(label);
    button?.click();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(callService).not.toHaveBeenCalled();
  });
});
