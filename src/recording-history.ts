import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { mdiArrowLeft, mdiCalendarBlankOutline, mdiCheck, mdiChevronRight, mdiClose, mdiDotsVertical, mdiFolderOutline, mdiPlayCircleOutline } from "@mdi/js";
import { localize, type TranslationKey } from "./localize";
import { capabilities } from "./utilities/camera-capabilities";
import type { HomeAssistant, NormalizedConfig } from "./types";
import { browse, cameraFolder, frigateFolders, objectImages, pastFrame, protectRing, resolve, type Playback, type Recording } from "./media/history";
import { archiveHls, preparePlayback, resolutions } from "./media/latest-recording";
import { historyRows, type HistoryRow } from "./media/history-rows";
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
  @property({ attribute: false }) nativeDialog = false;
  private readonly parents: { list: Recording[]; query: string; count: number; top: number }[] = [];
  @state() private quality?: Recording;
  @state() private qualities: Recording[] = [];
  @state() private ready = false;
  private retried = false;
  private requestedQuality?: string;
  @state() private path: Recording[] = [];
  @state() private list: Recording[] = [];
  @state() private selection?: Recording;
  @state() private playback?: Playback;
  @state() private loading = true;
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
      "button:not([disabled]), ha-icon-button, ha-button:not([disabled]), summary, ha-list-item-button, ha-input-search, input, video[controls], ha-hls-player",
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
      this.parents.push({ list: this.list, query: this.query, count: this.count,
        top: this.renderRoot.querySelector(".library")?.scrollTop ?? 0 });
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
      const parent = this.parents.pop()!;
      this.list = parent.list;
      this.query = parent.query;
      this.count = parent.count;
      void this.updateComplete.then(() => this.renderRoot.querySelector(".library")?.scrollTo?.(0, parent.top));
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

  private tile = (item: Recording) => html`<button class="item image" type="button" @click=${() => this.open(item)}>
    <span class="thumb">${glyph(item.folder ? mdiFolderOutline : mdiPlayCircleOutline)}
      ${item.thumbnail ? keyed(item.thumbnail, html`<img loading="lazy" alt="" src=${item.thumbnail}
        @error=${(e: Event) => { (e.currentTarget as HTMLImageElement).hidden = true; }}>`) : nothing}</span>
    <span class="name">${item.title}</span>
    ${item.date ? html`<time datetime=${item.date}>${customElements.get("ha-relative-time")
      ? html`<ha-relative-time .datetime=${item.date}></ha-relative-time>`
      : new Date(item.date).toLocaleString(this.hass.language)}</time>` : nothing}
  </button>`;

  private row = ({ item, label, detail, day }: HistoryRow) => {
    const icon = day ? mdiCalendarBlankOutline : item.folder ? mdiFolderOutline : mdiPlayCircleOutline;
    const content = html`<span slot="start" class="graphic" aria-hidden="true">${glyph(icon)}
        ${item.thumbnail && !day ? keyed(item.thumbnail, html`<img loading="lazy" alt="" src=${item.thumbnail}
          @error=${(e: Event) => { (e.currentTarget as HTMLImageElement).hidden = true; }}>`) : nothing}
      </span><span slot="headline" class="name">${label}</span>${item.folder || detail
        ? html`<span slot="end" class="meta">${item.folder ? glyph(mdiChevronRight) : detail}</span>` : nothing}`;
    return customElements.get("ha-list-item-button")
      ? html`<ha-list-item-button class="item" title=${item.title}
          @click=${() => this.open(item)}>${content}</ha-list-item-button>`
      : html`<button class="item row" type="button" title=${item.title}
          @click=${() => this.open(item)}>${content}</button>`;
  };

  private switchScope = () => {
    this.all = !this.all;
    this.reloadRoot();
  };

  private reloadRoot() {
    this.list = [];
    this.query = "";
    this.count = PAGE;
    void this.load();
    void this.focusBack();
  }

  private selectOption = (value: string) => {
    if (value === "scope") return this.switchScope();
    if (value === this.quality?.id || !this.qualities.some(item => item.id === value)) return;
    this.requestedQuality = value;
    this.reloadRoot();
  };

  public menuActive(event: KeyboardEvent) {
    if (this.renderRoot.querySelector<HTMLElement & { open: boolean }>("ha-dropdown")?.open) return true;
    const menu = this.renderRoot.querySelector<HTMLDetailsElement>("details[open]");
    if (menu && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      menu.open = false;
      menu.querySelector("summary")?.focus();
      return true;
    }
    return false;
  }

  private options(slot: string) {
    if (this.selection || this.path.length || !(this.scoped || this.all)) return nothing;
    const label = this.t("viewer.more_actions");
    const choices = [{ value: "scope", text: this.t(this.all ? "history.folders" : "history.all"), selected: false }];
    if (!this.all && this.qualities.length > 1) {
      choices.push(...this.qualities.map(item => ({ value: item.id, text: item.title, selected: item === this.quality })));
    }
    if (customElements.get("ha-dropdown") && customElements.get("ha-dropdown-item")) {
      return html`<ha-dropdown slot=${slot} placement="bottom-end"
        @wa-select=${(event: CustomEvent<{ item: { value: string } }>) => this.selectOption(event.detail.item.value)}>
        <ha-icon-button slot="trigger" class="options" .path=${mdiDotsVertical} .label=${label}></ha-icon-button>
        ${choices.map(choice => html`<ha-dropdown-item .value=${choice.value} ?selected=${choice.selected}>
          ${choice.selected ? html`<ha-svg-icon slot="icon" .path=${mdiCheck}></ha-svg-icon>` : nothing}
          ${choice.text}</ha-dropdown-item>`)}
      </ha-dropdown>`;
    }
    return html`<details slot=${slot} @focusout=${(event: FocusEvent) => {
      const menu = event.currentTarget as HTMLDetailsElement;
      if (event.relatedTarget && !menu.contains(event.relatedTarget as Node)) menu.open = false;
    }}><summary class="options" aria-label=${label}>${glyph(mdiDotsVertical)}</summary>
      <div class="choices">${choices.map(choice => html`<button type="button"
        @click=${(e: Event) => {
          (e.currentTarget as HTMLElement).closest("details")!.open = false;
          this.selectOption(choice.value);
        }}>${choice.text}${choice.selected ? glyph(mdiCheck) : nothing}</button>`)}</div>
    </details>`;
  }

  private filter = (event: Event) => {
    this.query = (event.currentTarget as HTMLInputElement).value;
    this.count = PAGE;
    this.renderRoot.querySelector(".library")?.scrollTo?.(0, 0);
  };

  private search() {
    const label = this.t("history.search");
    return customElements.get("ha-input-search")
      ? html`<ha-input-search aria-label=${label} .placeholder=${label} .value=${this.query}
          @input=${this.filter} @wa-clear=${this.filter}></ha-input-search>`
      : html`<input type="search" aria-label=${label} placeholder=${label} .value=${this.query} @input=${this.filter}>`;
  }

  private library() {
    const images = this.path.length || this.all ? [] : objectImages(this.hass, this.config);
    const search = this.query.toLowerCase().trim();
    const rows = historyRows(this.hass, this.list);
    const items = search ? rows.filter(row => (row.label + " " + row.item.title).toLowerCase().includes(search)) : rows;
    const grid = this.list.length > 0 && this.list.every(item => !item.folder && !item.video && item.thumbnail);
    const page = items.slice(0, this.count);
    return html`${!this.loading && !this.failed && this.list.length >= 10 ? this.search() : nothing}
      <div class="library" aria-busy=${String(this.loading)}>
        ${images.length ? html`<h3>${this.t("history.latest")}</h3><div class="grid">${images.map(this.tile)}</div>` : nothing}
        ${this.loading ? this.spinner() : this.failed ? this.failure() : html`
          ${items.length ? grid ? html`<div class="grid">${page.map(row => this.tile(row.item))}</div>`
            : page.map(this.row)
            : html`<p class="message" role="status">${this.t(search ? "history.no_results" : "history.empty")}</p>`}
          ${items.length > this.count ? html`<ha-button appearance="plain"
            @click=${() => { this.count += PAGE; }}>${this.t("history.more")}</ha-button>` : nothing}
        `}</div>`;
  }

  private spinner() {
    return html`<div class="message" role="status"><ha-spinner></ha-spinner>${this.t("history.loading")}</div>`;
  }

  private failure() {
    return html`<div class="message" role="alert">${this.t("history.failed")}
      <ha-button @click=${() => { this.retried = false; void this.load(); }}>${this.t("history.retry")}</ha-button></div>`;
  }

  private control(path: string, label: string, click: () => void, back = false) {
    const slot = this.nativeDialog ? (back ? "headerNavigationIcon" : "headerActionItems")
      : (back ? "navigationIcon" : "actionItems");
    const cls = back ? "back" : "exit";
    return customElements.get("ha-icon-button")
      ? html`<ha-icon-button class=${cls} slot=${slot} .path=${path} .label=${label} @click=${click}></ha-icon-button>`
      : html`<button type="button" class=${cls} slot=${slot} aria-label=${label} @click=${click}>${glyph(path)}</button>`;
  }

  protected updated() {
    this.toggleAttribute("playing", !!this.selection);
  }

  private close = () => this.dispatchEvent(new Event("history-close"));

  protected render() {
    const current = this.selection ?? this.path.at(-1);
    const title = current ? historyRows(this.hass, [current])[0]!.label : this.t("history.recordings");
    const camera = this.hass.states[capabilities(this.hass, this.config).historyId];
    const subtitle = this.all ? this.t("history.all")
      : this.scoped ? camera?.attributes.friendly_name || this.channel?.title : undefined;
    const back = this.control(mdiArrowLeft, this.t(current || this.all ? "history.back"
      : this.fromDashboard ? "history.dashboard" : "history.exit"), this.back, true);
    const close = this.control(mdiClose, this.t("viewer.close_aria"), this.close);
    const body = this.selection ? this.failed ? this.failure() : this.playback ? this.player(this.playback)
      : this.spinner() : this.library();
    if (this.nativeDialog) {
      return html`<ha-dialog open flexcontent .headerTitle=${title} .headerSubtitle=${subtitle}
        width=${this.selection ? "large" : "medium"}
        @closed=${(event: Event) => { if (event.target === event.currentTarget) this.close(); }}>
        ${back}${this.options("headerActionItems")}${close}${body}
      </ha-dialog>`;
    }
    return html`<ha-dialog-header>
      ${back}<span slot="title" title=${title}>${title}</span>
      ${subtitle ? html`<span slot="subtitle">${subtitle}</span>` : nothing}
      ${this.options("actionItems")}${close}
    </ha-dialog-header>${body}`;
  }

  static styles = css`
    :host {
      --library-height:min(72dvh, 560px);
      display:flex; flex-direction:column; min-height:0; width:100%;
      color:var(--primary-text-color);
    }
    :host([playing]) { --library-height:min(86dvh,900px); }
    ha-dialog { --dialog-content-padding:0; }
    @media (min-width:451px) and (min-height:501px) {
      ha-dialog { --ha-dialog-min-height:var(--library-height); --ha-dialog-max-height:var(--library-height); }
    }
    :host { height:var(--library-height); }
    @media (max-width:600px), (max-height:500px) {
      :host { height:100%; }
    }
    ha-dialog-header { flex:none; }
    ha-dialog-header:not(:defined) {display:flex; align-items:center; gap:var(--ha-space-3,12px); padding:var(--ha-space-3,12px)}
    [slot=title], [slot=subtitle] { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    [slot=title] { flex:1; }
    [slot=subtitle], .meta, .graphic, time { color:var(--secondary-text-color); }
    .library { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:0 var(--ha-space-3,12px) var(--ha-space-3,12px); }
    h3 { font:var(--ha-font-body-m,inherit); margin:0 0 var(--ha-space-3,12px); }
    .grid { display:grid; gap:var(--ha-space-3,12px); grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr)); margin-block-end:var(--ha-space-4,16px); }
    button, input, summary {font:inherit; color:inherit; background:none; border:none; cursor:pointer;}
    input, ha-input-search {flex:none; margin:0 var(--ha-space-4,16px) var(--ha-space-3,12px);}
    input {cursor:text; background:var(--secondary-background-color);padding:var(--ha-space-3,12px);}
    .row, .choices button {display:flex;align-items:center;text-align:start;width:100%;min-height:48px;
      gap:var(--ha-space-4,16px);padding:var(--ha-space-2,8px) var(--ha-space-3,12px);}
    .row:hover, .choices button:hover {background:var(--secondary-background-color);}
    .row .name { flex:1; min-width:0; }
    .graphic, .meta { display:grid; place-items:center; position:relative; }
    .graphic:has(img:not([hidden])) {width:64px;aspect-ratio:16/9;}
    .image {text-align:start; display:flex; flex-direction:column; min-width:0; gap:var(--ha-space-1,4px); padding:0;}
    .thumb {position:relative; width:100%; aspect-ratio:16/9; overflow:hidden; display:grid; place-items:center;
      border-radius:var(--ha-border-radius-md,var(--ha-card-border-radius)); background:var(--secondary-background-color);}
    .image:hover .thumb {outline:2px solid var(--primary-color);outline-offset:-2px}
    .thumb img, .graphic img {position:absolute; inset:0; width:100%; height:100%; object-fit:cover}
    .name {overflow-wrap:anywhere}
    time {font-size:var(--ha-font-size-s)}
    svg {width:24px; height:24px;fill:currentColor;}
    summary {display:grid;place-items:center;min-height:44px;min-width:44px;list-style:none}
    summary::-webkit-details-marker {display:none}
    .choices {position:absolute;z-index:2;inset-inline-end:var(--ha-space-3,12px);width:max-content;
      max-height:60dvh;overflow:auto;background:var(--card-background-color,#fff);box-shadow:var(--ha-card-box-shadow,0 2px 8px #0003);}
    .message,.save {display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:var(--ha-space-3,12px);padding:var(--ha-space-3,12px);}
    .message {box-sizing:border-box;min-height:100%;margin:0}
    .grid + .message {min-height:0}

    .waiting {position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:8px;color:white;pointer-events:none}
    .playback {position:relative;background:black;min-height:0; flex:1; display:flex; flex-direction:column}
    .playback .save {background:var(--card-background-color,#fff);flex:none}
    .playback > :is(img,video,ha-hls-player) {min-height:0;overflow:hidden; width:100%; object-fit:contain; background:black; flex:1;}
  `;
}
