import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import type { HomeAssistant } from "../types";
import { mediaUrl } from "./history";

// The HA Media panel registers its thumbnail element lazily. On a fresh
// dashboard use the same authenticated API, leaving capacity for playback.
const pending = new Set<() => void>();
let active = 0;
function pump() {
  while (active < 3 && pending.size) {
    const next = pending.values().next().value!;
    pending.delete(next);
    next();
  }
}

@customElement("ring-view-history-thumbnail")
export class HistoryThumbnail extends LitElement {
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) url = "";
  // HA Media renders a CSS background with no public load/error event. Rows
  // need a decoded image before allocating a column. Grids have fixed tiles.
  @property({ attribute: false }) compact = false;
  @state() private source?: string;
  @state() private nativePath?: string;
  private observer?: IntersectionObserver;
  private request?: AbortController;

  connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this.watch();
  }

  disconnectedCallback() {
    this.reset();
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has("url") || changed.has("compact")) this.watch();
  }

  private reset() {
    this.observer?.disconnect();
    pending.delete(this.start);
    this.request?.abort();
    if (this.source) URL.revokeObjectURL(this.source);
    this.removeAttribute("loaded");
    this.source = this.nativePath = undefined;
  }

  private watch() {
    this.reset();
    if (!this.isConnected || !this.url) return;
    if (typeof IntersectionObserver === "undefined") return this.start();
    this.observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || !this.isConnected) return;
      this.observer?.disconnect();
      this.start();
    });
    this.observer.observe(this);
  }

  private start = () => {
    const url = mediaUrl(this.hass, this.url);
    if (!url || !this.isConnected) return;
    const { pathname, search } = new URL(url);
    if (pathname.startsWith("//")) return;
    const path = pathname + search;
    if (!this.compact && customElements.get("ha-media-browser-thumbnail")) {
      this.nativePath = path;
      return;
    }
    if (!this.hass.fetchWithAuth) return;
    if (active >= 3) {
      pending.add(this.start);
      return;
    }
    const controller = this.request = new AbortController();
    active++;
    void this.fetchImage(path, controller.signal).finally(() => {
      active--;
      pump();
    });
  };

  private async fetchImage(path: string, signal: AbortSignal) {
    try {
      const result = await this.hass.fetchWithAuth!(path, { signal });
      if (!result.ok || signal.aborted) return;
      const image = await result.blob();
      if (!signal.aborted && image.type.startsWith("image/")) this.source = URL.createObjectURL(image);
    } catch { /* Leave the play icon in place when a thumbnail is unavailable. */ }
  }

  protected render() {
    if (this.nativePath) return html`<ha-media-browser-thumbnail .url=${this.nativePath}></ha-media-browser-thumbnail>`;
    return this.source ? html`<img alt="" src=${this.source}
      @load=${this.imageLoaded} @error=${this.reset}>` : nothing;
  }

  private imageLoaded(event: Event) {
    const img = event.currentTarget as HTMLImageElement;
    if (this.isConnected && img.currentSrc === this.source && img.naturalWidth) {
      this.setAttribute("loaded", "");
    }
  }

  static styles = css`
    :host {display:block;position:absolute;inset:0;--ha-media-browser-thumbnail-fit:cover}
    img {display:block;width:100%;height:100%;object-fit:cover}
  `;
}
