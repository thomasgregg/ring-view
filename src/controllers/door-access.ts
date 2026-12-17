import { localize, type TranslationKey } from "../localize";
import type { HassEntity } from "../types";
import { entityIsUnavailable, supportsLockOpen } from "../utilities/entity-validation";
import type { ActionHost } from "./action-host";

type DoorActionStatus = "idle" | "holding" | "working" | "success" | "error";
type DoorContactState = "open" | "closed" | "unknown";
const DOOR_HOLD_DURATION_MS = 1_600;
// A viewer can be replaced while the service call is still in flight.
const pendingDoors = new WeakMap<object, Set<string>>();
const doorChanges = new EventTarget();
const DOOR_SUCCESS_DURATION_MS = 2_000;
const DOOR_ERROR_DURATION_MS = 3_000;

export class DoorAccessController {
  constructor(
    private readonly host: ActionHost,
    private readonly restoreBlocked: () => boolean,
    private readonly doorWaitingForLiveVideo: () => boolean,
  ) {}

  private readonly refresh = () => {
    if (this.host.config?.door_entity) this.host.requestUpdate();
  };

  public connect(): void { doorChanges.addEventListener("change", this.refresh); }
  public disconnect(): void { doorChanges.removeEventListener("change", this.refresh); }

  private _status: DoorActionStatus = "idle";
  public get status() { return this._status; }
  private set status(value: DoorActionStatus) {
    if (this._status === value) return;
    this._status = value;
    this.host.requestUpdate();
  }
  private doorPointerId?: number;
  private doorKeyboardPressed = false;
  private doorHoldTimer?: number;
  private doorFeedbackTimer?: number;
  private doorActionToken = 0;

  public entity(): HassEntity | undefined {
    const entityId = this.host.config?.door_entity;
    return entityId ? this.host.hass?.states[entityId] : undefined;
  }

  public contactState(): DoorContactState | undefined {
    const entityId = this.host.config?.door_contact_entity;
    if (!entityId) return undefined;
    const state = this.host.hass?.states[entityId]?.state;
    if (state === "on" || state === "open") return "open";
    if (state === "off" || state === "closed") return "closed";
    return "unknown";
  }

  private pending(): boolean {
    const hass = this.host.hass;
    return !!(hass && this.host.config?.door_entity
      && pendingDoors.get(hass.connection ?? hass.callService ?? hass)?.has(this.host.config.door_entity));
  }

  public disabled(): boolean {
    const entity = this.entity();
    if (
      !this.host.config?.door_entity
      || this.restoreBlocked()
      || this.host.hass?.connection?.connected === false
      || this.contactState() === "open"
      || entityIsUnavailable(entity)
      || entity?.state === "jammed"
      || this.pending()
      || this.status === "working"
      || this.status === "success"
    ) {
      return true;
    }
    if (this.doorWaitingForLiveVideo()) {
      return true;
    }
    if (this.host.config.door_action === "open") {
      return !supportsLockOpen(entity) || ["open", "opening"].includes(entity?.state ?? "");
    }
    return ["unlocked", "unlocking", "open", "opening"].includes(entity?.state ?? "");
  }

  public labelKey(): TranslationKey {
    const entity = this.entity();
    if (this.contactState() === "open") {
      return "door.contact_open";
    }
    if (entityIsUnavailable(entity)) return "door.unavailable";
    if (entity?.state === "jammed") return "door.jammed";
    if (this.host.config?.door_action === "open" && !supportsLockOpen(entity)) {
      return "door.open_unsupported";
    }
    if (this.doorWaitingForLiveVideo()) {
      return this.host.config?.door_action === "open" ? "door.open_when_ready" : "door.unlock_when_ready";
    }
    if (
      this.pending() || this.status === "working"
      || (this.host.config?.door_action === "unlock" && entity?.state === "unlocking")
      || (this.host.config?.door_action === "open" && entity?.state === "opening")
    ) {
      return this.host.config?.door_action === "open" ? "door.opening" : "door.unlocking";
    }
    if (this.host.config?.door_action === "open" && entity?.state === "open") {
      return "door.opened";
    }
    if (
      this.host.config?.door_action === "unlock"
      && ["unlocked", "open"].includes(entity?.state ?? "")
    ) {
      return "door.unlocked";
    }
    if (this.status === "success") {
      return this.host.config?.door_action === "open" ? "door.open_sent" : "door.unlock_sent";
    }
    if (this.host.config?.door_hold_to_activate) {
      return this.host.config.door_action === "open" ? "door.hold_to_open" : "door.hold_to_unlock";
    }
    return this.host.config?.door_action === "open" ? "door.open" : "door.unlock";
  }

  public readonly pointerDown = (event: PointerEvent): void => {
    if (
      !this.host.config?.door_hold_to_activate
      || event.button !== 0
      || !event.isPrimary
      || this.doorPointerId !== undefined
      || this.disabled()
    ) {
      return;
    }
    event.preventDefault();
    (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId);
    this.doorPointerId = event.pointerId;
    this.beginDoorHold();
  };

  public readonly pointerEnd = (event: PointerEvent): void => {
    if (this.doorPointerId !== event.pointerId) return;
    this.doorPointerId = undefined;
    this.cancelHold();
  };

  public readonly keyDown = (event: KeyboardEvent): void => {
    if (
      !this.host.config?.door_hold_to_activate
      || ![" ", "Enter"].includes(event.key)
      || event.repeat
      || this.doorKeyboardPressed
      || this.disabled()
    ) {
      return;
    }
    event.preventDefault();
    this.doorKeyboardPressed = true;
    this.beginDoorHold();
  };

  public readonly keyUp = (event: KeyboardEvent): void => {
    if (![" ", "Enter"].includes(event.key) || !this.doorKeyboardPressed) return;
    event.preventDefault();
    this.doorKeyboardPressed = false;
    this.cancelHold();
  };

  public readonly blur = (): void => {
    if (this.doorKeyboardPressed) this.cancelHold();
  };

  public readonly click = (): void => {
    if (this.host.config?.door_hold_to_activate || this.disabled()) return;
    void this.executeDoorAction();
  };

  private beginDoorHold(): void {
    if (this.doorHoldTimer !== undefined || this.disabled()) return;
    this.clearDoorFeedback();
    this.status = "holding";
    this.doorHoldTimer = window.setTimeout(() => {
      this.doorHoldTimer = undefined;
      this.doorPointerId = undefined;
      this.doorKeyboardPressed = false;
      void this.executeDoorAction();
    }, DOOR_HOLD_DURATION_MS);
  }

  public cancelHold(): void {
    if (this.doorHoldTimer !== undefined) {
      window.clearTimeout(this.doorHoldTimer);
      this.doorHoldTimer = undefined;
    }
    this.doorPointerId = undefined;
    this.doorKeyboardPressed = false;
    if (this.status === "holding") this.status = "idle";
  }

  private async executeDoorAction(): Promise<void> {
    const hass = this.host.hass;
    const entityId = this.host.config?.door_entity;
    const action = this.host.config?.door_action;
    if (
      !hass
      || !entityId
      || !action
      || this.disabled()
      || document.hidden
    ) {
      this.cancelHold();
      return;
    }

    this.cancelHold();
    this.clearDoorFeedback();
    this.status = "working";
    const token = ++this.doorActionToken;
    const owner = hass.connection ?? hass.callService ?? hass;
    const pending = pendingDoors.get(owner) ?? new Set<string>();
    pendingDoors.set(owner, pending);
    pending.add(entityId);
    doorChanges.dispatchEvent(new Event("change"));
    let timeout: number | undefined;
    let timedOut = false;

    try {
      if (!hass.callService) throw new Error("Home Assistant service API unavailable");
      await Promise.race([
        hass.callService("lock", action, { entity_id: entityId }),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => {
            timedOut = true;
            reject(new Error("Door response timed out"));
          }, 30_000);
        }),
      ]);
      if (token !== this.doorActionToken || !this.host.open) return;
      const message = localize(
        this.host.hass,
        action === "open" ? "door.open_sent" : "door.unlock_sent",
      );
      this.status = "success";
      this.host.setViewerFeedback("door", message, "status");
      this.doorFeedbackTimer = window.setTimeout(() => {
        if (token !== this.doorActionToken) return;
        this.doorFeedbackTimer = undefined;
        this.host.clearViewerFeedback("door");
        this.status = "idle";
      }, DOOR_SUCCESS_DURATION_MS);
    } catch {
      if (token !== this.doorActionToken || !this.host.open) return;
      const message = localize(
        this.host.hass,
        timedOut ? "door.unconfirmed" : action === "open" ? "door.open_failed" : "door.unlock_failed",
      );
      this.status = "error";
      this.host.setViewerFeedback("door", message, "error");
      this.doorFeedbackTimer = window.setTimeout(() => {
        if (token !== this.doorActionToken) return;
        this.doorFeedbackTimer = undefined;
        this.host.clearViewerFeedback("door");
        this.status = "idle";
      }, DOOR_ERROR_DURATION_MS);
    } finally {
      window.clearTimeout(timeout);
      pending.delete(entityId);
      doorChanges.dispatchEvent(new Event("change"));
    }
  }

  private clearDoorFeedback(): void {
    if (this.doorFeedbackTimer !== undefined) {
      window.clearTimeout(this.doorFeedbackTimer);
      this.doorFeedbackTimer = undefined;
    }
    this.host.clearViewerFeedback("door");
    if (["success", "error"].includes(this.status)) {
      this.status = "idle";
    }
  }

  public reset(): void {
    this.cancelHold();
    this.clearDoorFeedback();
    this.doorActionToken += 1;
    this.status = "idle";
  }
}
