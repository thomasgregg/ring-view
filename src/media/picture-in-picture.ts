import { MjpegPicture } from "./mjpeg-picture";
import { DashboardPicture, documentPictureFor } from "./dashboard-picture";
import type { HassEntity, HomeAssistant } from "../types";

/** A single rendered video. HA can prepare its MJPEG video on demand. */
export interface PictureSource {
  video: HTMLVideoElement;
  request?: () => Promise<void>;
  mjpeg?: boolean;
  park?: () => boolean;
}

// The document reports the outer shadow host, which may contain several cards.
// Always check the video in its own root before closing a system window.
function ownsWindow(video: HTMLVideoElement): boolean {
  const root = video.getRootNode() as Document | ShadowRoot;
  return root.pictureInPictureElement === video || document.pictureInPictureElement === video;
}

async function closeWindow(video: HTMLVideoElement): Promise<void> {
  if (ownsWindow(video)) await document.exitPictureInPicture();
}

export function supportsPictureInPicture(): boolean {
  return Boolean(document.pictureInPictureEnabled
    && typeof document.exitPictureInPicture === "function"
    && typeof HTMLVideoElement.prototype.requestPictureInPicture === "function");
}

// Some renderers report metadata before the first nonzero videoWidth
// and never send a separate resize when that frame becomes playable.
const pictureReadinessEvents = [
  "loadedmetadata", "loadeddata", "canplay", "playing", "resize", "emptied", "error",
] as const;

export class PictureInPicture {
  private dashboard?: DashboardPicture;
  private source?: PictureSource;
  private operation?: object;
  private entered = false;
  private available = false;
  private waiting = false;

  constructor(
    private readonly changed: () => void,
    private readonly onEnter: () => void,
    private readonly onLeave: (removed: boolean) => void,
    private readonly onFailure: (error: unknown) => void,
  ) {}

  get active(): boolean {
    return this.entered;
  }

  get visible(): boolean {
    return this.available || this.active;
  }

  // Native menu items are not exposed to page scripts. Limit this heuristic
  // to a real, PiP-capable desktop Chromium video with its own controls.
  // HA can wrap a normal video in its own request method. A parked stream
  // is different: its visible mirror has native PiP disabled.
  get nativeMenu(): boolean {
    const source = this.source;
    return !!(this.available && source?.video.controls && !source.mjpeg && !source.park
      && /(?:Chrome|Chromium)\//.test(navigator.userAgent) && !/Android|Mobile/.test(navigator.userAgent));
  }

  get waitingForVideo(): boolean {
    return this.waiting;
  }

  get busy(): boolean {
    return this.operation !== undefined;
  }

  private recordingPicture?: MjpegPicture;

  prepareRecording(): void {
    if (!this.busy && !this.active && this.visible) this.recordingPicture?.prepare();
  }

  bind(source?: PictureSource, recordingRoot?: ParentNode): void {
    const image = source?.mjpeg && recordingRoot && !source.video.disablePictureInPicture
      ? MjpegPicture.imageFor(source.video) : undefined;
    if (image && image === this.recordingPicture?.image) {
      this.refresh();
      return;
    }
    const picture = image && recordingRoot ? new MjpegPicture(image, recordingRoot) : undefined;
    if (picture) source = { video: picture.video, mjpeg: true, request: () => picture.request() };
    const video = source?.video;
    if (this.source?.video !== video) {
      this.reset(Boolean(video));
      this.recordingPicture = picture;
      video?.addEventListener("enterpictureinpicture", this.enter);
      video?.addEventListener("leavepictureinpicture", this.leave);
      for (const name of pictureReadinessEvents) {
        video?.addEventListener(name, this.refresh);
      }
    }
    this.source = source;
    this.refresh();
    if (video && !this.entered && ownsWindow(video)) this.enter();
  }

  private refresh = (): void => {
    const video = this.source?.video;
    const available = Boolean(
      video?.isConnected && !video.error && !video.disablePictureInPicture
      && document.pictureInPictureEnabled && typeof document.exitPictureInPicture === "function"
      && typeof video.requestPictureInPicture === "function"
      && (this.source?.mjpeg || (video.readyState >= 1 && video.videoWidth > 0)),
    );
    const waiting = Boolean(!available && video?.isConnected && !video.error
      && !video.disablePictureInPicture && !video.readyState
      && typeof video.requestPictureInPicture === "function" && supportsPictureInPicture());
    if (available === this.available && waiting === this.waiting) return;
    this.waiting = waiting;
    this.available = available;
    this.changed();
  };

  private enter = (): void => {
    if (this.entered) return;
    this.entered = true;
    this.onEnter();
    this.changed();
  };

  private leave = (): void => this.end(false);

  private end(removed: boolean): void {
    if (!this.entered) return;
    this.entered = false;
    this.onLeave(removed);
    this.changed();
  }

  handoff(entity: HassEntity, connection: HomeAssistant["connection"], label: string): void {
    if (this.source && ownsWindow(this.source.video) && this.source.park?.()) {
      this.reset(false, true);
      return;
    }
    if (this.dashboard?.handoff(entity, connection, label)) this.dashboard = undefined;
  }

  async toggle(inlineLive = false): Promise<void> {
    this.refresh();
    const source = this.source;
    if (!source || !this.visible || this.busy) return;
    const video = source.video;
    const operation = this.operation = {};
    this.changed();
    try {
      const api = inlineLive && !source.park && !source.mjpeg ? documentPictureFor(video) : undefined;
      if (this.dashboard) {
        this.dashboard.close();
      } else if (this.active) {
        await closeWindow(video);
        if (this.operation === operation && !ownsWindow(video)) this.leave();
      } else if (api) {
        const popup = await api.requestWindow({
          width: 360, height: Math.round(360 * video.videoHeight / video.videoWidth),
        });
        if (this.operation !== operation || popup.closed || !video.isConnected) {
          popup.close();
          return;
        }
        try {
          this.dashboard = new DashboardPicture(popup, video, () => {
            this.dashboard = undefined;
            this.leave();
          });
          this.enter();
        } catch (error) {
          popup.close();
          throw error;
        }
      } else {
        // No await before the browser request. It needs the click's user activation.
        if (source.request) await source.request();
        else await video.requestPictureInPicture();
        if (this.operation !== operation) {
          if (this.source?.video !== video) await closeWindow(video);
        } else if (ownsWindow(video)) {
          this.enter();
        }
      }
    } catch (error) {
      if (this.operation === operation) this.onFailure(error);
    } finally {
      if (this.operation === operation) {
        this.operation = undefined;
        this.changed();
      }
    }
  }

  reset(replacingVideo = false, parked = false): void {
    const video = this.source?.video;
    if (!video) return;
    this.source = undefined;
    this.operation = undefined;
    this.available = false;
    this.waiting = false;
    video.removeEventListener("enterpictureinpicture", this.enter);
    video.removeEventListener("leavepictureinpicture", this.leave);
    for (const name of pictureReadinessEvents) {
      video.removeEventListener(name, this.refresh);
    }
    if (!parked) void closeWindow(video).catch(() => undefined);
    this.recordingPicture?.dispose();
    this.recordingPicture = undefined;
    this.end(!replacingVideo);
    this.dashboard?.close();
    this.dashboard = undefined;
    this.changed();
  }
}
