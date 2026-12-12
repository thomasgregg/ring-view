import type { HomeAssistant, NormalizedConfig } from "../types";

type Connection = HomeAssistant["connection"];
let floating: InlineLive | undefined;
let returning: InlineLive | undefined;

export function floatingLiveFor(config: NormalizedConfig): InlineLive | undefined {
  return floating?.entityId === config.live_entity ? floating : undefined;
}

export function applicationRoot(): ShadowRoot | undefined {
  if (!document.pictureInPictureEnabled || window.top !== window
    || typeof HTMLVideoElement.prototype.requestPictureInPicture !== "function") return;
  return document.querySelector("home-assistant")?.shadowRoot ?? undefined;
}

// HA disposes its peer connection when ha-camera-stream disconnects. Keep
// that one player in the app root from the outset. Only its display
// copy belongs to the dashboard, which HA is free to destroy and recreate.
export class InlineLive {
  readonly player = document.createElement("ring-view-native-camera-adapter");
  private timer?: number;
  private video?: HTMLVideoElement;
  private disposed = false;

  static acquire(entityId: string, connection: Connection): InlineLive {
    if (returning?.entityId === entityId && returning.connection === connection
      && returning.player.isConnected && returning.video?.srcObject) {
      const current = returning;
      returning = undefined;
      window.clearTimeout(current.timer);
      current.unwatch();
      return current;
    }
    return new InlineLive(entityId, connection);
  }

  private constructor(readonly entityId: string, private readonly connection: Connection) {
    this.player.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;pointer-events:none";
    this.player.inert = true;
    this.player.controls = false;
    this.player.allowExoPlayer = false;
    this.player.connection = connection;
  }

  park(video: HTMLVideoElement): boolean {
    if (this.disposed || !video.isConnected || this.connection?.connected === false
      || this.player.pictureSource?.video !== video || !video.srcObject) return false;
    this.player.stopTalking();
    floating?.close();
    floating = this;
    this.video = video;
    video.addEventListener("leavepictureinpicture", this.close);
    video.addEventListener("emptied", this.close);
    video.addEventListener("error", this.close);
    window.addEventListener("pagehide", this.close);
    this.connection?.addEventListener?.("disconnected", this.close);
    document.dispatchEvent(new Event("ring-view-picture-changed"));
    return true;
  }

  returnPicture(): "live" {
    if (floating !== this) return "live";
    returning?.close();
    floating = undefined;
    returning = this;
    this.video?.removeEventListener("leavepictureinpicture", this.close);
    // Allow the returning card to resolve its provider and adopt this exact
    // player. A removed card or a different provider must not leak playback.
    this.timer = window.setTimeout(this.close, 3500);
    if (this.video?.matches(":picture-in-picture")) {
      void document.exitPictureInPicture().catch(this.close);
    }
    this.notify();
    return "live";
  }

  private notify(): void {
    document.dispatchEvent(new Event("ring-view-picture-changed"));
    document.dispatchEvent(new Event("viewer-closed"));
  }

  private unwatch(): void {
    this.video?.removeEventListener("leavepictureinpicture", this.close);
    this.video?.removeEventListener("emptied", this.close);
    this.video?.removeEventListener("error", this.close);
    window.removeEventListener("pagehide", this.close);
    this.connection?.removeEventListener?.("disconnected", this.close);
  }

  close = (): void => {
    if (this.disposed) return;
    this.disposed = true;
    this.unwatch();
    window.clearTimeout(this.timer);
    this.player.remove();
    if (returning === this) returning = undefined;
    if (floating === this) {
      floating = undefined;
      this.notify();
    }
  };
}
