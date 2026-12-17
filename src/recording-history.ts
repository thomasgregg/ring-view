import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { mdiArrowLeft, mdiClose, mdiFolderOutline, mdiPlayCircleOutline } from "@mdi/js";
import { localize, type TranslationKey } from "./localize";
import { capabilities } from "./utilities/camera-capabilities";
import type { HomeAssistant, NormalizedConfig } from "./types";
import { browse, cameraFolder, frigateFolders, objectImages, pastFrame, protectRing, resolve, type Playback, type Recording } from "./media/history";
import { archiveHls, preparePlayback, resolutions } from "./media/latest-recording";
import { buildSnapshotFilename } from "./utilities/snapshot";

const PAGE = 24;
const glyph = (path: string) => html`<svg aria-hidden="true" viewBox="0 0 24 24"><path d=${path}></path></svg>`;

// Mounted only after an explicit user action, while the parent stream is suspended.
@customElement("ring-view-history")
export class RecordingHistory extends LitElement {
  @property({ attribute: false }) hass!: HomeAssistant;
  @property({ attribute: false }) config!: NormalizedConfig;
  @property({ attribute: false }) exit!: () => void;
  @property({ attribute: false }) fromDashboard = false;
  @state() private quality?: Recording;
  @state() private qualities: Recording[] = [];
  @state() private ready = false;
  private retried = false;
  private requestedQuality?: string;
  @state() private path: Recording[] = [];
  @state() private list: Recording[] = [];
  @state() private selection?: Recording;
  @state() private playback?: Playback;
  @state() private loading = false;
  @state() private failed = false;
  @state() private query = "";
  @state() private count = PAGE;
  @state() private saving?: TranslationKey;
  private generation = 0;
  // Keep the automatically selected channel separate from user navigation.
  // The host knows whether Back should restore the dashboard or the viewer.
  private channel?: Recording;
  @state() private scoped = false;
  @state() private all = false;
  private route() {
    return this.channel ? [this.channel, ...(this.quality ? [this.quality] : []), ...this.path] : this.path;
  }
  private timer?: number;
  private scrollPosition = 0;

  private t = (key: TranslationKey) => localize(this.hass, key);
  protected firstUpdated() {
    void this.focusBack();
    queueMicrotask(() => { if (this.isConnected) void this.load(); });
  }

  public disconnectedCallback() {
    this.cancel();
    super.disconnectedCallback();
  }

  private cancel() {
    ++this.generation;
    window.clearTimeout(this.timer);
    this.loading = false;
  }

  public cycleFocus(event: KeyboardEvent) {
    const controls = Array.from(this.renderRoot.querySelectorAll<HTMLElement>(
      "button:not([disabled]), ha-icon-button, ha-button:not([disabled]), input, video[controls], ha-hls-player",
    )).filter(el => el.getClientRects().length);
    const active = this.shadowRoot?.activeElement;
    if (!active || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
      event.preventDefault();
      (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  }

  private async focusBack() {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(".back")?.focus({ preventScroll: true });
  }

  private playbackError(generation: number) {
    if (generation !== this.generation || !this.selection || !this.isConnected) return;
    this.cancel();
    this.playback = undefined;
    if (!this.retried && !this.ready && this.selection.video) {
      this.retried = true;
      this.loading = true;
      this.timer = window.setTimeout(() => void this.load(), 600);
    } else {
      this.failed = true;
    }
  }

  private async load() {
    this.cancel();
    const generation = this.generation;
    this.failed = false;
    this.loading = true;
    this.saving = undefined;
    this.playback = undefined;
    this.ready = false;
    this.timer = window.setTimeout(() => {
      if (this.selection) return this.playbackError(generation);
      this.cancel();
      this.failed = true;
    }, 20000);
    try {
      if (this.selection) {
        const playback = await preparePlayback(this.hass, this.selection);
        if (generation === this.generation) this.playback = playback;
      } else {
        const { history: root, historyId, archive } = capabilities(this.hass, this.config);
        const id = this.path.at(-1)?.id ?? root;
        if (!id) throw new Error("No source");
        let items = await browse(this.hass, id);
        if (generation !== this.generation) return;
        const home = !this.path.length;
        if (home) {
          this.channel = this.quality = undefined;
          this.qualities = [];
          this.scoped = false;
        }
        const automatic = home && !this.all && !this.config.history_source;
        if (home && root === "media-source://frigate") {
          const folders = frigateFolders(this.hass, automatic ? historyId : "", items);
          this.scoped = folders.scoped;
          items = folders.items;
        }
        const ring = root === "media-source://unifiprotect"
          ? protectRing(this.hass, this.config, items, this.t("history.ring")) : undefined;
        const channel = automatic && (archive.platform === "reolink" || archive.platform === "unifiprotect")
          ? cameraFolder(this.hass, this.config, items) : undefined;
        if (channel) {
          try {
            const children = await browse(this.hass, channel.id);
            if (generation !== this.generation) return;
            this.channel = channel;
            this.scoped = true;
            items = children;
            const options = resolutions(channel, children, this.hass.entities?.[historyId]?.translation_key);
            if (options) {
              const quality = options.choices.find(i => i.id === this.requestedQuality) ?? options.preferred;
              try {
                const days = await browse(this.hass, quality.id);
                if (generation !== this.generation) return;
                this.qualities = options.choices;
                this.quality = quality;
                items = days;
              } catch {
                if (generation !== this.generation) return;
                // Keep the advertised folders usable if the default cannot load.
              }
            }
          } catch {
            if (generation !== this.generation) return;
            // Keep the original folder chooser available for a manual retry.
          }
        }
        this.list = ring ? [ring, ...items] : items;
        if (ring) {
          // A thumbnail failure must never prevent access to the event.
          void resolve(this.hass, { id: ring.thumbnailId, title: ring.title }).then(image => {
            if (generation === this.generation && image.kind === "image") {
              this.list = [{ ...ring, thumbnail: image.url }, ...items];
            }
          }).catch(() => {});
        }
      }
    } catch {
      if (this.selection) this.playbackError(generation);
      else if (generation === this.generation) this.failed = true;
    } finally {
      if (generation === this.generation) {
        window.clearTimeout(this.timer);
        this.loading = false;
        if (this.playback?.kind === "hls") {
          this.timer = window.setTimeout(() => this.playbackError(generation), 20000);
        }
      }
    }
  }

  private open(item: Recording) {
    if (item.folder) {
      this.path = [...this.path, item];
      this.list = [];
      this.count = PAGE;
      this.query = "";
    } else {
      this.scrollPosition = this.renderRoot.querySelector(".library")?.scrollTop ?? 0;
      this.retried = false;
      this.selection = item;
    }
    void this.load();
    void this.focusBack();
  }

  public back = () => {
    this.cancel();
    this.failed = false;
    this.saving = undefined;
    if (this.selection) {
      this.selection = undefined;
      this.playback = undefined;
      if (!this.list.length) void this.load();
      void this.updateComplete.then(() => this.renderRoot.querySelector(".library")?.scrollTo?.(0, this.scrollPosition));
    } else if (this.path.length) {
      this.path = this.path.slice(0, -1);
      this.list = [];
      this.query = "";
      this.count = PAGE;
      void this.load();
    } else if (this.all) {
      this.switchScope();
      return;
    } else {
      this.exit();
      return;
    }
    void this.focusBack();
  };

  private save = async () => {
    const video = this.renderRoot.querySelector<HTMLVideoElement>("video")
      ?? this.renderRoot.querySelector<HTMLElement & {videoElement?: HTMLVideoElement}>("ha-hls-player")?.videoElement;
    if (!this.selection || !this.hass.callService || this.saving === "snapshot.saving") return;
    if (!video || video.readyState < 2 || video.seeking) {
      this.saving = "snapshot.frame_failed";
      return;
    }
    const frame = pastFrame(this.hass, this.selection, this.route(), video.currentTime);
    if (!frame) { this.saving = "snapshot.frame_failed"; return; }
    const token = this.generation;
    this.saving = "snapshot.saving";
    try {
      await this.hass.callService("reolink", "snapshot_past", {
        timestamp: frame.timestamp, filename: buildSnapshotFilename(this.hass, this.config),
      }, { entity_id: frame.camera });
      if (token === this.generation) this.saving = "snapshot.saved";
    } catch {
      if (token === this.generation) this.saving = "snapshot.frame_failed";
    }
  };

  private player(media: Playback) {
    const generation = this.generation;
    const error = () => this.playbackError(generation);
    const loaded = () => {
      if (generation !== this.generation) return;
      this.ready = true;
      window.clearTimeout(this.timer);
    };
    const muted = this.config.recording_muted;
    const save = this.config.show_snapshot_button && !this.config.snapshotDisabled && this.hass.callService
      && this.selection && pastFrame(this.hass, this.selection, this.route(), 0);
    return html`<div class="playback">${keyed(media, media.kind === "image"
      ? html`<img src=${media.url} alt=${this.selection?.title || ""} @error=${error}>`
      : media.kind === "hls" && customElements.get("ha-hls-player")
        ? archiveHls(media.url, muted, this.ready, loaded, error)
        : html`<video .muted=${muted} ?controls=${this.ready} playsinline autoplay src=${media.url}
            @loadeddata=${loaded} @error=${error}></video>`)}
      ${!this.ready && media.kind !== "image" ? html`<div class="waiting" role="status">
        <ha-spinner></ha-spinner>${this.t("history.loading")}</div>` : nothing}
      ${save ? html`<div class="save"><ha-button appearance="plain" @click=${this.save}
        ?disabled=${this.saving === "snapshot.saving"}>${this.t("snapshot.save_ha")}</ha-button>
        <span role="status">${this.saving ? this.t(this.saving) : nothing}</span></div>` : nothing}</div>`;
  }

  private tile = (item: Recording) => html`<button class="item" type="button" @click=${() => this.open(item)}>
    <span class="thumb">${glyph(item.folder ? mdiFolderOutline : mdiPlayCircleOutline)}
      ${item.thumbnail ? keyed(item.thumbnail, html`<img loading="lazy" alt="" src=${item.thumbnail}
        @error=${(e: Event) => { (e.currentTarget as HTMLImageElement).hidden = true; }}>`) : nothing}</span>
    <span class="name">${item.title}</span>
    ${item.date ? html`<time datetime=${item.date}>${customElements.get("ha-relative-time")
      ? html`<ha-relative-time .datetime=${item.date}></ha-relative-time>`
      : new Date(item.date).toLocaleString(this.hass.language)}</time>` : nothing}
  </button>`;

  private switchScope = () => {
    this.all = !this.all;
    this.list = [];
    this.query = "";
    this.count = PAGE;
    void this.load();
    void this.focusBack();
  };

  private library() {
    const images = this.path.length || this.all ? [] : objectImages(this.hass, this.config);
    const search = this.query.toLowerCase().trim();
    const items = search ? this.list.filter(i => i.title.toLowerCase().includes(search)) : this.list;
    const camera = this.hass.states[capabilities(this.hass, this.config).historyId];
    return html`<div class="library">
      ${!this.path.length && (this.scoped || this.all) ? html`<div class="scope">
        <h3>${this.all ? this.t("history.all") : camera?.attributes.friendly_name || this.t("history.folders")}</h3>
        <ha-button appearance="plain" @click=${this.switchScope}>
          ${this.t(this.all ? "history.folders" : "history.all")}</ha-button>
      </div>` : nothing}
      ${!this.path.length && this.quality && this.qualities.length > 1 ? html`<div class="quality">
        ${this.qualities.map(item => html`<ha-button
          appearance=${item === this.quality ? "filled" : "plain"} aria-pressed=${String(item === this.quality)}
          @click=${() => {
            if (item === this.quality) return;
            this.requestedQuality = item.id;
            this.query = "";
            this.count = PAGE;
            this.list = [];
            void this.load();
          }}>${item.title}</ha-button>`)}
      </div>` : nothing}
      ${images.length ? html`<h3>${this.t("history.latest")}</h3><div class="grid">${images.map(this.tile)}</div>` : nothing}
      ${this.loading ? html`<div class="message" role="status"><ha-spinner></ha-spinner>${this.t("history.loading")}</div>`
        : this.failed ? this.failure() : html`
          ${!this.path.length && !this.scoped && !this.all ? html`<h3>${this.t("history.browse")}</h3>` : nothing}
          ${this.list.length > 8 ? html`<input type="search" aria-label=${this.t("history.search")}
            placeholder=${this.t("history.search")} .value=${this.query} @input=${(e: Event) => {
              this.query = (e.target as HTMLInputElement).value;
              this.count = PAGE;
            }}>` : nothing}
          ${items.length ? html`<div class="grid">${items.slice(0, this.count).map(this.tile)}</div>`
            : html`<p role="status">${this.t("history.empty")}</p>`}
          ${items.length > this.count ? html`<ha-button @click=${() => { this.count += PAGE; }}>${this.t("history.more")}</ha-button>` : nothing}
        `}</div>`;
  }

  private failure() {
    return html`<div class="message" role="alert">${this.t("history.failed")}
      <ha-button @click=${() => { this.retried = false; void this.load(); }}>${this.t("history.retry")}</ha-button></div>`;
  }

  private control(path: string, label: string, click: () => void, back = false) {
    const slot = back ? "navigationIcon" : "actionItems";
    const cls = back ? "back" : "exit";
    return customElements.get("ha-icon-button")
      ? html`<ha-icon-button class=${cls} slot=${slot} .path=${path} .label=${label} @click=${click}></ha-icon-button>`
      : html`<button type="button" class=${cls} slot=${slot} aria-label=${label} @click=${click}>${glyph(path)}</button>`;
  }

  protected updated() {
    this.toggleAttribute("playing", !!this.selection);
    this.toggleAttribute("compact", !this.selection && this.list.length <= 3
      && (this.path.length > 0 || this.all || objectImages(this.hass, this.config).length <= 3));
  }

  protected render() {
    const title = this.selection?.title || this.path.at(-1)?.title || this.t("history.title");
    return html`<ha-dialog-header>
      ${this.control(mdiArrowLeft, this.t(this.selection || this.path.length || this.all ? "history.back" : this.fromDashboard ? "history.dashboard" : "history.exit"), this.back, true)}
      <span slot="title" title=${title}>${title}</span>
      ${this.control(mdiClose, this.t("viewer.close_aria"), () => this.dispatchEvent(new Event("history-close")))}
    </ha-dialog-header>
    ${this.selection ? this.failed ? this.failure() : this.playback ? this.player(this.playback)
      : html`<div class="message" role="status"><ha-spinner></ha-spinner>${this.t("history.loading")}</div>` : this.library()}`;
  }

  static styles = css`
    :host { display:flex; flex-direction:column; max-height:min(80dvh,800px); min-height:0;
      background:var(--ha-dialog-surface-background,var(--card-background-color,#fff)); color:var(--primary-text-color); }
    :host([playing]) { height:min(86dvh,900px); max-height:calc(100dvh - 34px); }
    @media (max-width:600px), (max-height:500px) and (orientation:landscape) {
      :host, :host([playing]) { height:100%; max-height:100%; }
    }
    ha-dialog-header { flex:none; }
    ha-dialog-header:not(:defined) {display:flex; align-items:center; gap:var(--ha-space-3,12px)}
    [slot=title] { display:block; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .scope {display:flex;align-items:center;justify-content:space-between;gap:var(--ha-space-2,8px);flex-wrap:wrap}
    .quality {display:flex;flex-wrap:wrap;gap:var(--ha-space-2,8px);margin-block-end:var(--ha-space-3,12px);}
    .library { min-height:0; overflow:auto; overscroll-behavior:contain; padding:var(--ha-space-4,16px); }
    h3 { font:var(--ha-font-body-m,inherit); margin:0 0 var(--ha-space-3,12px); }
    .grid { display:grid; gap:var(--ha-space-3,12px); grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr)); margin-block-end:var(--ha-space-4,16px); }
    button, input {font:inherit; color:inherit; background:none; border:none; cursor:pointer;}
    .grid:last-child {margin-block-end:0}
    input {box-sizing:border-box; width:100%; cursor:text; border-bottom:1px solid var(--divider-color);
      margin-block-end:var(--ha-space-4,16px); padding:var(--ha-space-2,8px); }
    .item {text-align:start; display:flex; flex-direction:column; min-width:0; gap:var(--ha-space-1,4px); padding:0;}
    .thumb {position:relative; width:100%; aspect-ratio:16/9; overflow:hidden; display:grid; place-items:center;
      border-radius:var(--ha-border-radius-md,var(--ha-card-border-radius)); background:var(--secondary-background-color);}
    .item:hover .thumb {outline:2px solid var(--primary-color);outline-offset:-2px}
    .thumb img {position:absolute; inset:0; width:100%; height:100%; object-fit:cover}
    .name {overflow-wrap:anywhere}
    time {color:var(--secondary-text-color);font-size:var(--ha-font-size-s)}
    svg {width:24px; height:24px;fill:currentColor;}
    .message,.save {display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:var(--ha-space-3,12px);padding:var(--ha-space-3,12px);}
    .waiting {position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:8px;color:white;pointer-events:none}
    .playback {position:relative;background:black;min-height:0; flex:1; display:flex; flex-direction:column}
    .playback .save {background:var(--card-background-color,#fff);flex:none}
    .playback > :is(img,video,ha-hls-player) {min-height:0;overflow:hidden; width:100%; object-fit:contain; background:black; flex:1;}
  `;
}
