/** A single rendered video. HA can prepare its MJPEG video on demand. */
export interface PictureSource {
  video: HTMLVideoElement;
  request?: () => Promise<void>;
  mjpeg?: boolean;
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

export class PictureInPicture {
  private source?: PictureSource;
  private operation?: object;
  private entered = false;
  private available = false;
  private waiting = false;

  constructor(
    private readonly changed: () => void,
    private readonly onEnter: () => void,
    private readonly onLeave: (removed: boolean) => void,
    private readonly onFailure: () => void,
  ) {}

  get active(): boolean {
    return this.entered;
  }

  get visible(): boolean {
    return this.available || this.active;
  }

  get waitingForVideo(): boolean {
    return this.waiting;
  }

  get busy(): boolean {
    return this.operation !== undefined;
  }

  bind(source?: PictureSource): void {
    const old = this.source?.video;
    const video = source?.video;
    if (old !== video) {
      this.reset(Boolean(video));
      video?.addEventListener("enterpictureinpicture", this.enter);
      video?.addEventListener("leavepictureinpicture", this.leave);
      video?.addEventListener("loadedmetadata", this.refresh);
      video?.addEventListener("resize", this.refresh);
      video?.addEventListener("emptied", this.refresh);
      video?.addEventListener("error", this.refresh);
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

  async toggle(): Promise<void> {
    this.refresh();
    const source = this.source;
    if (!source || !this.visible || this.busy) return;
    const video = source.video;
    const operation = this.operation = {};
    this.changed();
    try {
      if (this.active) {
        await closeWindow(video);
        if (this.operation === operation && !ownsWindow(video)) this.leave();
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
    } catch {
      if (this.operation === operation) this.onFailure();
    } finally {
      if (this.operation === operation) {
        this.operation = undefined;
        this.changed();
      }
    }
  }

  reset(replacingVideo = false): void {
    const video = this.source?.video;
    if (!video) return;
    this.source = undefined;
    this.operation = undefined;
    this.available = false;
    this.waiting = false;
    video.removeEventListener("enterpictureinpicture", this.enter);
    video.removeEventListener("leavepictureinpicture", this.leave);
    video.removeEventListener("loadedmetadata", this.refresh);
    video.removeEventListener("resize", this.refresh);
    video.removeEventListener("emptied", this.refresh);
    video.removeEventListener("error", this.refresh);
    void closeWindow(video).catch(() => undefined);
    this.end(!replacingVideo);
    this.changed();
  }
}
