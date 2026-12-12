import type { HassEntity, HomeAssistant, NormalizedConfig } from "../types";
import type { RingViewNativeCameraAdapter } from "./native-camera-adapter";

interface DocumentPicture {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

export function documentPictureFor(video: HTMLVideoElement): DocumentPicture | undefined {
  if (typeof MediaStream === "undefined" || !(video.srcObject instanceof MediaStream)
    || !video.srcObject.getVideoTracks().length || window.top !== window) return;
  return (window as Window & { documentPictureInPicture?: DocumentPicture }).documentPictureInPicture;
}

let detached: DashboardPicture | undefined;
export function dashboardPictureFor(config: NormalizedConfig): DashboardPicture | undefined {
  return detached?.entityId === config.live_entity ? detached : undefined;
}

/** One floating window. While the card exists it owns playback and audio.
 * HA stops the WebRTC tracks when a view is removed. Only then request one
 * replacement stream under the application root, without talkback or controls. */
export class DashboardPicture {
  private readonly path = location.pathname;
  private readonly screen: HTMLVideoElement;
  private readonly status: HTMLElement;
  private adapter?: RingViewNativeCameraAdapter;
  private timer?: number;
  private closed = false;
  private connection?: HomeAssistant["connection"];
  private muted: boolean;
  private source?: HTMLVideoElement;
  public entityId?: string;

  constructor(
    private readonly popup: Window,
    source: HTMLVideoElement,
    private onClose?: () => void,
  ) {
    const doc = popup.document;
    doc.body.style.cssText = "margin:0;background:black;color:white;display:grid;place-items:center;height:100vh;font:14px system-ui";
    this.screen = doc.createElement("video");
    this.screen.style.cssText = "width:100vw;height:100vh;object-fit:contain;display:block";
    this.screen.autoplay = true;
    this.screen.playsInline = true;
    this.screen.muted = true;
    this.screen.disablePictureInPicture = true;
    this.screen.srcObject = source.srcObject;
    this.muted = source.muted;
    this.source = source;
    source.addEventListener("volumechange", this.syncSource);
    source.addEventListener("loadedmetadata", this.syncSource);
    this.status = doc.createElement("span");
    this.status.style.position = "absolute";
    doc.body.append(this.screen, this.status);
    popup.addEventListener("pagehide", this.close, { once: true });
    window.addEventListener("pagehide", this.close, { once: true });
  }

  private syncSource = (): void => {
    if (!this.source) return;
    this.muted = this.source.muted;
    if (this.source.srcObject && this.screen.srcObject !== this.source.srcObject) {
      this.screen.srcObject = this.source.srcObject;
    }
  };

  private releaseSource(): void {
    this.source?.removeEventListener("volumechange", this.syncSource);
    this.source?.removeEventListener("loadedmetadata", this.syncSource);
    this.source = undefined;
  }

  public handoff(entity: HassEntity, connection: HomeAssistant["connection"], label: string): boolean {
    if (this.closed || this.popup.closed || location.pathname === this.path
      || connection?.connected === false || !document.body.isConnected) return false;
    this.releaseSource();
    this.onClose = undefined;
    detached?.close();
    detached = this;
    this.entityId = entity.entity_id;
    this.connection = connection;
    connection?.addEventListener?.("disconnected", this.close);
    this.status.textContent = label;
    this.screen.srcObject = null;
    document.dispatchEvent(new Event("ring-view-picture-changed"));

    // Finish disconnecting the original HA player before starting its successor.
    queueMicrotask(() => {
      if (this.closed || this.popup.closed) return this.close();
      const adapter = this.adapter = document.createElement("ring-view-native-camera-adapter");
      adapter.style.cssText = "position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;pointer-events:none";
      adapter.inert = true;
      adapter.stateObj = entity;
      adapter.connection = connection;
      adapter.controls = false;
      adapter.allowExoPlayer = false;
      adapter.muted = this.muted;
      adapter.addEventListener("native-media-error", this.close);
      adapter.addEventListener("native-media-ready", this.follow);
      adapter.addEventListener("native-video-changed", this.follow);
      adapter.addEventListener("ring-view-media-aspect-ratio", this.follow);
      this.timer = window.setTimeout(this.close, 30000);
      // The application shadow root supplies HA's API and connection contexts.
      (document.querySelector("home-assistant")?.shadowRoot ?? document.body).append(adapter);
    });
    return true;
  }

  private follow = (): void => {
    const stream = this.adapter?.pictureSource?.video.srcObject;
    if (this.closed || !(stream instanceof MediaStream) || !stream.getVideoTracks().length) return;
    if (this.screen.srcObject === stream) return;
    this.screen.onplaying = () => {
      window.clearTimeout(this.timer);
      this.status.textContent = "";
    };
    this.screen.srcObject = stream;
    this.screen.onerror = this.close;
  };

  public returnPicture(): "live" {
    this.close();
    return "live";
  }

  public close = (): void => {
    if (this.closed) return;
    this.closed = true;
    this.releaseSource();
    window.clearTimeout(this.timer);
    window.removeEventListener("pagehide", this.close);
    this.popup.removeEventListener("pagehide", this.close);
    this.connection?.removeEventListener?.("disconnected", this.close);
    this.screen.srcObject = null;
    this.adapter?.remove();
    if (!this.popup.closed) this.popup.close();
    if (detached === this) {
      detached = undefined;
      document.dispatchEvent(new Event("ring-view-picture-changed"));
      document.dispatchEvent(new Event("viewer-closed"));
    }
    this.onClose?.();
  };
}
