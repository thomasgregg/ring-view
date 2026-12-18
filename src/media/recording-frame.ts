// Ask for an exportable response only on the first load of a remote clip.
// A browser can still play a resource that does not grant canvas access.
export function needsRecordingCors(source?: string): boolean {
  if (!source) return false;
  try {
    const url = new URL(source, document.baseURI);
    return /^https?:$/.test(url.protocol) && url.origin !== location.origin;
  } catch {
    return false;
  }
}

function decoded(video: HTMLVideoElement): boolean {
  return video.isConnected && !video.error && !video.seeking && video.readyState >= 2
    && video.videoWidth > 0 && video.videoHeight > 0;
}

// A blank frame can become readable later. A blocked canvas must stay blocked.
function readFrame(video: HTMLVideoElement, width: number): HTMLCanvasElement | "pending" | undefined {
  if (!decoded(video)) return;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.max(1, Math.round(width * video.videoHeight / video.videoWidth));
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx || !canvas.toBlob) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    // SecurityError for opaque responses. Transparent pixels also catch
    // decoders that expose dimensions before drawing their first frame.
    if (!ctx.getImageData(0, 0, 1, 1).data[3]) return "pending";
    return canvas;
  } catch {
    return;
  }
}

const EVENTS = ["loadeddata", "canplay", "playing", "pause", "seeked", "seeking", "emptied", "error", "resize"];

// Cache successful and blocked probes. Only a blank frame needs another look.
export class RecordingFrame {
  constructor(private readonly changed: () => void) {}
  private video?: HTMLVideoElement;
  private source?: string;
  private stream?: HTMLVideoElement["srcObject"];
  private readable?: boolean | "pending";
  private nextFrame?: number;
  private visible = false;

  public bind(video?: HTMLVideoElement): void {
    if (video !== this.video) {
      this.cancelProbe();
      for (const name of EVENTS) this.video?.removeEventListener(name, this.check);
      this.video = video;
      this.readable = undefined;
      for (const name of EVENTS) video?.addEventListener(name, this.check);
    }
    this.check();
  }

  private cancelProbe(): void {
    if (this.nextFrame === undefined) return;
    this.video?.cancelVideoFrameCallback?.(this.nextFrame);
    this.nextFrame = undefined;
  }

  // Some decoders fire all readiness events before presenting a frame.
  // Request one retry, never a loop. Pause and seek also work without this API.
  private retryOnPresentation(video: HTMLVideoElement): void {
    if (this.nextFrame !== undefined || !video.requestVideoFrameCallback) return;
    const id = video.requestVideoFrameCallback(() => {
      if (this.nextFrame !== id || this.video !== video) return;
      this.nextFrame = undefined;
      if (this.readable === "pending") this.check(undefined, true);
    });
    this.nextFrame = id;
  }

  private check = (event?: Event, presented = false): void => {
    const video = this.video;
    const replaced = this.source !== video?.currentSrc || this.stream !== video?.srcObject
      || event?.type === "emptied";
    if (replaced) {
      this.cancelProbe();
      this.source = video?.currentSrc;
      this.stream = video?.srcObject;
      this.readable = undefined;
    }
    const ready = !!video && decoded(video) && event?.type !== "emptied";
    if (ready && (this.readable === undefined || (this.readable === "pending" && (event || presented)))) {
      const probe = readFrame(video, 1);
      this.readable = probe === "pending" ? "pending" : !!probe;
      if (this.readable === "pending" && !presented) this.retryOnPresentation(video);
      else this.cancelProbe();
    }
    const visible = ready && this.readable === true;
    if (visible !== this.visible || (replaced && visible)) {
      this.visible = visible;
      this.changed();
    }
  };

  public current(): HTMLVideoElement | undefined {
    const v = this.video;
    return this.visible && v && decoded(v) && v.currentSrc === this.source
      && v.srcObject === this.stream ? v : undefined;
  }

  public preview(): HTMLCanvasElement | undefined {
    const video = this.current();
    if (!video) return;
    const canvas = readFrame(video, 96);
    if (canvas === "pending") {
      this.readable = "pending";
      this.retryOnPresentation(video);
      this.check();
      return;
    }
    if (!canvas) this.block();
    return canvas;
  }

  public block(): void {
    this.cancelProbe();
    this.readable = false;
    this.check();
  }
}

export function encodeRecordingFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const canvas = readFrame(video, video.videoWidth);
  if (!canvas || canvas === "pending") return Promise.resolve(null);
  return new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.95));
}
