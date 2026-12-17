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

function readFrame(video: HTMLVideoElement, width: number): HTMLCanvasElement | undefined {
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
    if (!ctx.getImageData(0, 0, 1, 1).data[3]) return;
    return canvas;
  } catch {
    return;
  }
}

const EVENTS = ["loadeddata", "canplay", "playing", "seeked", "seeking", "emptied", "error", "resize"];

// One small read per decoded source, never a timer or a per-frame callback.
export class RecordingFrame {
  constructor(private readonly changed: () => void) {}
  private video?: HTMLVideoElement;
  private source?: string;
  private stream?: HTMLVideoElement["srcObject"];
  private readable?: boolean;
  private visible = false;

  public bind(video?: HTMLVideoElement): void {
    if (video !== this.video) {
      for (const name of EVENTS) this.video?.removeEventListener(name, this.check);
      this.video = video;
      this.readable = undefined;
      for (const name of EVENTS) video?.addEventListener(name, this.check);
    }
    this.check();
  }

  private check = (event?: Event): void => {
    const video = this.video;
    const replaced = this.source !== video?.currentSrc || this.stream !== video?.srcObject
      || event?.type === "emptied";
    if (replaced) {
      this.source = video?.currentSrc;
      this.stream = video?.srcObject;
      this.readable = undefined;
    }
    const ready = !!video && decoded(video) && event?.type !== "emptied";
    if (ready && this.readable === undefined) this.readable = !!readFrame(video, 1);
    const visible = ready && !!this.readable;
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
    const canvas = video && readFrame(video, 96);
    if (!canvas) this.block();
    return canvas;
  }

  public block(): void {
    this.readable = false;
    this.check();
  }
}

export function encodeRecordingFrame(video: HTMLVideoElement): Promise<Blob | null> {
  const canvas = readFrame(video, video.videoWidth);
  if (!canvas) return Promise.resolve(null);
  return new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.95));
}
