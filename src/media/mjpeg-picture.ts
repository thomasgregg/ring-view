// Home Assistant's MJPEG player awaits play() before asking for PiP. On iOS
// that can leave the request without the original tap. Use only frames from
// the displayed player and keep HA's own hidden video and stream untouched.
export class TapForPicture extends Error {}

export class MjpegPicture {
  readonly video = document.createElement("video");
  private stream?: MediaStream;
  private drawTimer?: number;
  private expiry?: number;
  private prompted = false;

  static imageFor(video: HTMLVideoElement): HTMLImageElement | undefined {
    if (!(/iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
      || typeof HTMLCanvasElement.prototype.captureStream !== "function") return;
    const root = video.getRootNode();
    if (!(root instanceof ShadowRoot) || root.host.localName !== "ha-mjpeg-player") return;
    const image = root.querySelector("img");
    return image?.naturalWidth && image.naturalHeight ? image : undefined;
  }

  constructor(readonly image: HTMLImageElement, root: ParentNode) {
    const video = this.video;
    video.muted = video.defaultMuted = video.playsInline = true;
    video.disableRemotePlayback = true;
    video.setAttribute("aria-hidden", "true");
    video.style.cssText = "position:absolute;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none";
    video.addEventListener("leavepictureinpicture", () => this.stop());
    root.append(video);
  }

  private start(): MediaStream {
    if (this.stream) return this.stream;
    const image = this.image;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    const draw = () => context.drawImage(image, 0, 0, canvas.width, canvas.height);
    draw();
    const stream = this.stream = canvas.captureStream(15);
    this.video.srcObject = stream;
    this.drawTimer = window.setInterval(() => {
      if (!image.isConnected || !this.video.isConnected) return this.stop();
      try { draw(); } catch { /* Skip incomplete MJPEG frames. */ }
    }, 1000 / 15);
    this.expire();
    return stream;
  }

  private expire(): void {
    window.clearTimeout(this.expiry);
    this.expiry = window.setTimeout(() => this.stop(), 10000);
  }

  prepare(): void {
    if (this.stream) return;
    try {
      this.start();
      // A touch may not count as activation until touchend. Retry on click.
      void this.video.play().catch(() => undefined);
    } catch { this.stop(); }
  }

  async request(): Promise<void> {
    const video = this.video;
    try {
      const stream = this.start();
      const ready = video.readyState >= 1 && video.videoWidth > 0 && !video.paused;
      if (!ready) {
        await video.play();
        if (this.stream !== stream || !video.isConnected) return;
        if (!this.prompted && navigator.userActivation?.isActive === false) throw new TapForPicture();
      }
      try {
        // On a prepared video this runs synchronously in the click handler.
        await video.requestPictureInPicture();
      } catch (error) {
        if (!ready && !this.prompted && error instanceof DOMException && error.name === "NotAllowedError") {
          throw new TapForPicture();
        }
        throw error;
      }
      window.clearTimeout(this.expiry);
    } catch (error) {
      if (error instanceof TapForPicture && this.stream) {
        this.prompted = true;
        this.expire();
      } else this.stop();
      throw error;
    }
  }

  stop(): void {
    window.clearInterval(this.drawTimer);
    window.clearTimeout(this.expiry);
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    this.prompted = false;
    if (this.video.srcObject) this.video.srcObject = null;
  }

  dispose(): void {
    this.stop();
    this.video.remove();
  }
}
