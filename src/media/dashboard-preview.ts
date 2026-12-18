import { html, nothing, type ReactiveControllerHost } from "lit";
import { localize } from "../localize";
import type { HomeAssistant } from "../types";

// As in hui-image, stop showing a loading indicator after one camera refresh interval.
const LOAD_TIMEOUT = 10_000;

interface PreviewOptions {
  hass: HomeAssistant;
  entityId: string;
  url: string;
  feedback: boolean;
  onLoad: (image: HTMLImageElement) => void;
}

export function previewIdentity(hass: HomeAssistant, entityId: string): string {
  const entry = hass.entities?.[entityId];
  return JSON.stringify([entityId, entry?.device_id, entry?.unique_id, hass.user?.id]);
}

/** One dashboard position owns one visible still and at most one replacement.
 * Keep the actual decoded element: cloning it or using a CSS URL can make
 * another authenticated request, even when the URL is unchanged. */
export class DashboardPreview {
  private scope?: string;
  private connection?: HomeAssistant["connection"];
  private shown?: HTMLImageElement;
  private pending?: HTMLImageElement;
  private failed?: string;
  private timer?: number;
  private loadedAt = 0;
  private refresh = false;
  needsRender = false;

  constructor(private readonly host: ReactiveControllerHost & HTMLElement) {
    host.addController(this);
  }

  private update() {
    // An unrelated HA state update can be batched with an image event.
    this.needsRender = true;
    this.host.requestUpdate();
  }

  hostDisconnected() {
    this.cancel();
    this.failed = undefined;
  }

  hostConnected() {
    // Lit may reattach an existing card without updating any properties.
    if (this.scope !== undefined) this.update();
  }

  reset() {
    this.cancel();
    this.shown = undefined;
    this.failed = undefined;
    this.scope = undefined;
    this.connection = undefined;
    this.refresh = false;
    this.needsRender = false;
  }

  retry(refreshOldStill = false) {
    if (refreshOldStill && this.shown && !this.pending && Date.now() - this.loadedAt >= LOAD_TIMEOUT) {
      this.refresh = true;
    }
    if (this.failed || this.refresh) {
      this.failed = undefined;
      this.update();
    }
  }

  private cancel() {
    window.clearTimeout(this.timer);
    this.timer = undefined;
    if (this.pending) {
      this.pending.onload = this.pending.onerror = null;
      this.pending.removeAttribute("src");
      this.pending = undefined;
    }
  }

  private start({ entityId, url, onLoad }: PreviewOptions) {
    this.refresh = false;
    const image = new Image();
    this.pending = image;
    image.className = "poster";
    image.dataset.entityId = entityId;
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    image.style.visibility = "hidden";

    const fail = () => {
      if (this.pending !== image) return;
      this.cancel();
      this.failed = url;
      // Do not pass off a stale still as current after a failed refresh.
      this.shown = undefined;
      this.update();
    };
    image.onerror = fail;
    image.onload = async () => {
      if (this.pending !== image) return;
      try {
        if (image.decode && image.naturalWidth) await image.decode();
      } catch {
        fail();
        return;
      }
      if (this.pending !== image || !this.host.isConnected) return;
      window.clearTimeout(this.timer);
      this.timer = undefined;
      image.onload = image.onerror = null;
      this.pending = undefined;
      this.shown = image;
      this.loadedAt = Date.now();
      image.style.visibility = "visible";
      onLoad(image);
      this.update();
    };
    this.timer = window.setTimeout(fail, LOAD_TIMEOUT);
    image.src = url;
  }

  render(options: PreviewOptions) {
    this.needsRender = false;
    const { hass, entityId, feedback } = options;
    const url = hass.connection?.connected === false ? "" : options.url;
    const scope = previewIdentity(hass, entityId);
    if (scope !== this.scope || this.connection !== hass.connection || !url) {
      this.reset();
      this.scope = scope;
      this.connection = hass.connection;
    }
    if (this.failed !== url) this.failed = undefined;
    if (this.pending && this.pending.getAttribute("src") !== url) this.cancel();
    if (url && !this.failed && !this.pending && this.host.isConnected
      && (this.refresh || this.shown?.getAttribute("src") !== url)) {
      this.start(options);
    }
    // Decode replacements off-DOM. Only one image participates in layout.
    return html`${this.shown ?? this.pending ?? nothing}
      ${feedback && !this.shown ? this.status(hass) : nothing}`;
  }

  private status(hass: HomeAssistant) {
    if (this.pending) {
      const loading = localize(hass, "history.loading");
      return html`<div class="preview-status" role="status" aria-label=${loading}>${customElements.get("ha-spinner")
        ? html`<ha-spinner size="small"></ha-spinner>` : loading}</div>`;
    }
    const label = localize(hass, "card.preview_unavailable");
    return html`<div class="preview-status unavailable" role="status">${customElements.get("ha-camera-placeholder")
      ? html`<ha-camera-placeholder role="img" aria-label=${label}></ha-camera-placeholder>` : label}</div>`;
  }
}
