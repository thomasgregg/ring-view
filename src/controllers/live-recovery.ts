import type { HomeAssistant } from "../types";

interface RecoveryHost {
  readonly hass?: HomeAssistant;
  readonly config?: { two_way_audio: boolean };
  requestUpdate(): void;
}

/** One muted recovery attempt per interruption, including HA startup. */
export class LiveRecoveryController {
  private phase?: "waiting" | "attempting";
  private timer?: number;
  private connection?: HomeAssistant["connection"];

  constructor(
    private readonly host: RecoveryHost,
    private readonly eligible: () => boolean,
    private readonly unavailable: () => boolean,
    private readonly resume: () => void,
    private readonly timedOut: () => void,
  ) {}

  public get waiting() { return this.phase === "waiting"; }
  public get attempting() { return this.phase === "attempting"; }
  public get waitingForCamera() { return this.timer !== undefined; }

  public wait(forCamera = false): void {
    this.phase = "waiting";
    if (!forCamera || this.waitingForCamera) return;
    this.timer = window.setTimeout(() => {
      this.clear();
      this.timedOut();
    }, 30_000);
    this.host.requestUpdate();
  }

  public readonly tryResume = (): void => {
    if (!this.waiting || !this.eligible()) return;
    const connection = this.host.hass?.connection;
    if (this.connection !== connection) {
      this.connection?.removeEventListener?.("ready", this.ready);
      this.connection = connection;
      connection?.addEventListener?.("ready", this.ready);
    }
    if (document.hidden || connection?.connected === false ||
      (this.host.config?.two_way_audio && !connection) || this.unavailable()) return;
    this.clear();
    this.phase = "attempting";
    this.resume();
  };

  private readonly ready = (): void => {
    // Defer removal until HA has finished iterating its live listener array.
    queueMicrotask(this.tryResume);
  };

  public clear(): void {
    if (this.waitingForCamera) {
      window.clearTimeout(this.timer);
      this.timer = undefined;
      this.host.requestUpdate();
    }
    this.phase = undefined;
    this.connection?.removeEventListener?.("ready", this.ready);
    this.connection = undefined;
  }
}
