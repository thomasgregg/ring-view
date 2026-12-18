import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { mdiArrowLeft, mdiContentSaveOutline, mdiDownload, mdiCalendarBlankOutline, mdiCctv, mdiQualityHigh, mdiQualityLow, mdiChevronRight, mdiClose, mdiDotsVertical, mdiFolderOutline, mdiPlayCircleOutline } from "@mdi/js";
import { localize, type TranslationKey } from "./localize";
import { capabilities } from "./utilities/camera-capabilities";
import type { HomeAssistant, NormalizedConfig } from "./types";
import { browse, cameraFolder, frigateFolders, objectImages, protectRing, resolve, type Playback, type Recording } from "./media/history";
import { resolutions } from "./media/latest-recording";
import { historyRows, type HistoryRow } from "./media/history-rows";

import "./media/history-thumbnail";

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
  @property({ attribute: false }) snapshots?: { download?: () => void; save?: () => void };
  private requestedQuality?: string;
  @state() private path: Recording[] = [];
  @state() private list: Recording[] = [];
  @state() private selection?: Recording;
  @state() private playback?: Playback;
  @state() private loading = true;
  @state() private failed = false;
  @state() private query = "";
  @state() private count = PAGE;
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
      "button:not([disabled]), ha-icon-button, ha-button:not([disabled]), summary, ha-list-item-button, ha-input-search, input",
    )).filter(el => el.getClientRects().length);
    controls.push(...this.querySelectorAll<HTMLElement>("video[controls], ha-hls-player[controls], ha-button, button"));
    const active = this.shadowRoot?.activeElement ?? this.querySelector(":focus");
    if (!active || (event.shiftKey ? active === controls[0] : active === controls.at(-1))) {
      event.preventDefault();
      (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  }

  private async focusBack() {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(".back")?.focus({ preventScroll: true });
  }

  private async load() {
    this.cancel();
    const generation = this.generation;
    this.failed = false;
    this.loading = true;
    this.playback = undefined;
    this.timer = window.setTimeout(() => {
      this.cancel();
      this.failed = true;
    }, 20000);
    try {
      if (this.selection) {
        const playback = await resolve(this.hass, this.selection);
        if (playback.kind !== "image") throw new Error("Expected image");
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
      if (generation === this.generation) this.failed = true;
    } finally {
      if (generation === this.generation) {
        window.clearTimeout(this.timer);
        this.loading = false;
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
      this.selection = item;
      if (item.video) {
        this.dispatchEvent(new CustomEvent("history-play", { detail: { item, path: this.route() } }));
        void this.focusBack();
        return;
      }
    }
    void this.load();
    void this.focusBack();
  }

  public back = () => {
    this.cancel();
    this.failed = false;
    if (this.selection) {
      if (this.selection.video) this.dispatchEvent(new Event("history-return"));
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

  private image(media: Playback) {
    const generation = this.generation;
    return html`<div class="playback">${keyed(media, html`<img src=${media.url} alt=${this.selection?.title || ""}
      @error=${() => { if (generation === this.generation) this.failed = true; }}>`)}</div>`;
  }

  private thumbnail(item: Recording, compact = false) {
    return item.thumbnail ? keyed(item.thumbnail, html`<ring-view-history-thumbnail
      .hass=${this.hass} .compact=${compact} .url=${item.thumbnail}></ring-view-history-thumbnail>`) : nothing;
  }

  private tile = (item: Recording) => html`<button class="item image" type="button" @click=${() => this.open(item)}>
    <span class="thumb">${glyph(item.folder ? mdiFolderOutline : mdiPlayCircleOutline)}
      ${this.thumbnail(item)}</span>
    <span class="name">${item.title}</span>
    ${item.date ? html`<time datetime=${item.date}>${customElements.get("ha-relative-time")
      ? html`<ha-relative-time .datetime=${item.date}></ha-relative-time>`
      : new Date(item.date).toLocaleString(this.hass.language)}</time>` : nothing}
  </button>`;

  private columnLabels() {
    const labels = html`<span slot="start" class="graphic"></span>
      <span slot="headline" class="name">${this.t("history.start_time")}</span>
      <span slot="end">${this.t("history.duration")}</span>`;
    return customElements.get("ha-row-item") && customElements.get("ha-list-item-button")
      ? html`<ha-row-item class="columns" aria-hidden="true">${labels}</ha-row-item>`
      : html`<div class="columns row" aria-hidden="true">${labels}</div>`;
  }

  private row = ({ item, label, detail, day, supporting }: HistoryRow) => {
    const native = customElements.get("ha-list-item-button");
    const headline = html`<span slot="headline" class="name">${label}</span>`;
    const context = supporting ? html`<span slot="supporting-text">${supporting}</span>` : nothing;
    const icon = day ? mdiCalendarBlankOutline : item.folder ? mdiFolderOutline : mdiPlayCircleOutline;
    const content = html`<span slot="start" class="graphic" aria-hidden="true">
        ${customElements.get("ha-svg-icon") ? html`<ha-svg-icon .path=${icon}></ha-svg-icon>` : glyph(icon)}
        ${day ? nothing : this.thumbnail(item, true)}
      </span>${native || !supporting ? html`${headline}${context}`
        : html`<span class="row-text">${headline}${context}</span>`}${item.folder || detail
        ? html`<span slot="end" class="meta">${item.folder ? glyph(mdiChevronRight) : detail}</span>` : nothing}`;
    const description = detail
      ? [`${this.t("history.start_time")} ${label}`, supporting, `${this.t("history.duration")} ${detail}`].filter(Boolean).join(", ")
      : nothing;
    return native
      ? html`<ha-list-item-button class="item" aria-label=${description} title=${item.title}
          @click=${() => this.open(item)}>${content}</ha-list-item-button>`
      : html`<button class="item row" type="button" aria-label=${description} title=${item.title}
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
    if (this.selection) {
      if (value === "download") this.snapshots?.download?.();
      if (value === "save") this.snapshots?.save?.();
      return;
    }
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
    const label = this.t("viewer.more_actions");
    const choices: { value: string; icon: string; text: string; selected?: boolean }[] = [];
    if (this.selection?.video) {
      if (this.snapshots?.download) choices.push({ value: "download", icon: mdiDownload, text: this.t("snapshot.download") });
      if (this.snapshots?.save) choices.push({ value: "save", icon: mdiContentSaveOutline, text: this.t("snapshot.save_named") });
    } else if (!this.selection && !this.path.length && (this.scoped || this.all)) {
      choices.push({ value: "scope", icon: mdiCctv, text: this.t(this.all ? "history.folders" : "history.all") });
      if (!this.all && this.qualities.length > 1) {
        choices.push(...this.qualities.map(item => ({ value: item.id, text: item.title,
          icon: item.id.endsWith("|sub") ? mdiQualityLow : mdiQualityHigh, selected: item === this.quality })));
      }
    }
    if (!choices.length) return nothing;
    if (customElements.get("ha-dropdown") && customElements.get("ha-dropdown-item")) {
      return html`<ha-dropdown slot=${slot} placement="bottom-end"
        @wa-select=${(event: CustomEvent<{ item: { value: string } }>) => this.selectOption(event.detail.item.value)}>
        <ha-icon-button slot="trigger" class="options" .path=${mdiDotsVertical} .label=${label}></ha-icon-button>
        ${choices.map((choice, index) => html`${index === 1 && !this.selection ? html`<hr>` : nothing}
          <ha-dropdown-item .value=${choice.value} aria-current=${choice.selected ? "true" : nothing}>
            <ha-svg-icon slot="icon" .path=${choice.icon}></ha-svg-icon>${choice.text}
          </ha-dropdown-item>`)}
      </ha-dropdown>`;
    }
    return html`<details slot=${slot} @focusout=${(event: FocusEvent) => {
      const menu = event.currentTarget as HTMLDetailsElement;
      if (event.relatedTarget && !menu.contains(event.relatedTarget as Node)) menu.open = false;
    }}><summary class="options" aria-label=${label}>${glyph(mdiDotsVertical)}</summary>
      <div class="choices">${choices.map((choice, index) => html`${index === 1 && !this.selection ? html`<hr>` : nothing}
        <button type="button" aria-current=${choice.selected ? "true" : nothing}
        @click=${(e: Event) => {
          (e.currentTarget as HTMLElement).closest("details")!.open = false;
          this.selectOption(choice.value);
        }}>${glyph(choice.icon)}${choice.text}</button>`)}</div>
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

  private rows(page: HistoryRow[]) {
    const buttons = page.map(this.row);
    return customElements.get("ha-list-base") && customElements.get("ha-list-item-button")
      ? html`<ha-list-base>${buttons}</ha-list-base>` : buttons;
  }

  private showMore = async () => {
    // Match HA's Energy suggestions. Include any object tiles above the list.
    const firstNew = this.renderRoot.querySelectorAll(".library .item").length;
    this.count += PAGE;
    await this.updateComplete;
    this.renderRoot.querySelectorAll<HTMLElement>(".library .item")[firstNew]?.focus();
  };

  private moreButton() {
    const label = this.t("history.more");
    return html`<div class="show-more">
      ${customElements.get("ha-button")
        ? html`<ha-button appearance="plain" @click=${this.showMore}>${label}</ha-button>`
        : html`<button type="button" @click=${this.showMore}>${label}</button>`}
    </div>`;
  }

  private library() {
    const images = this.path.length || this.all ? [] : objectImages(this.hass, this.config);
    const search = this.query.toLowerCase().trim();
    const rows = historyRows(this.hass, this.list);
    const items = search ? rows.filter(row => [row.label, row.supporting, row.detail, row.item.title]
      .join(" ").toLowerCase().includes(search)) : rows;
    const grid = this.list.length > 0 && this.list.every(item => !item.folder && !item.video && item.thumbnail);
    const page = items.slice(0, this.count);
    const searchable = rows.length >= 10 && rows.some(({ item, label, detail, supporting }) =>
      supporting || item.folder || !item.video || (!detail && !/^\d{1,2}:\d{2}(?::\d{2})?(?:\s+\d+:\d{2}:\d{2})?$/.test(label.trim())));
    const ready = !this.loading && !this.failed;
    const timed = ready && items.length > 0 && rows.every(row => !!row.detail);
    return html`${ready && searchable ? this.search() : nothing}
      <div class="rows">
        ${timed ? this.columnLabels() : nothing}
        <div class="library" aria-busy=${String(this.loading)}>
          ${images.length ? html`<h3>${this.t("history.latest")}</h3><div class="grid">${images.map(this.tile)}</div>` : nothing}
          ${this.loading ? this.spinner() : this.failed ? this.failure() : html`
            ${items.length ? grid ? html`<div class="grid">${page.map(row => this.tile(row.item))}</div>`
              : this.rows(page)
              : html`<p class="message" role="status">${this.t(search ? "history.no_results" : "history.empty")}</p>`}
            ${items.length > this.count ? this.moreButton() : nothing}
          `}
        </div>
      </div>`;
  }

  private spinner() {
    return html`<div class="message" role="status">${customElements.get("ha-spinner")
      ? html`<ha-spinner></ha-spinner>` : this.t("history.loading")}</div>`;
  }

  private failure() {
    return html`<div class="message" role="alert">${this.t("history.failed")}
      <ha-button @click=${() => { void this.load(); }}>${this.t("history.retry")}</ha-button></div>`;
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
    const row = current && historyRows(this.hass, [current])[0];
    const day = this.selection?.video && this.path.at(-1);
    const date = day && historyRows(this.hass, [day])[0];
    const title = row && date && date.day && row.detail ? date.label + " · " + row.label
      : row?.supporting ? row.item.title : row?.label ?? this.t("history.recordings");
    const camera = this.hass.states[capabilities(this.hass, this.config).historyId];
    const channel = this.path.find(item => item.camera);
    const subtitle = channel?.camera ? this.hass.states[channel.camera]?.attributes.friendly_name || channel.title
      : this.all ? this.t("history.all")
      : this.scoped ? camera?.attributes.friendly_name || this.channel?.title : undefined;
    const back = this.control(mdiArrowLeft, this.t(current || this.all ? "history.back"
      : this.fromDashboard ? "history.dashboard" : "history.exit"), this.back, true);
    const close = this.control(mdiClose, this.t("viewer.close_aria"), this.close);
    const body = this.selection?.video ? html`<slot></slot>` : this.selection ? this.failed ? this.failure() : this.playback ? this.image(this.playback)
      : this.spinner() : this.library();
    if (this.nativeDialog) {
      return html`<ha-dialog open flexcontent .headerTitle=${title} .headerSubtitle=${subtitle}
        width=${this.selection ? "large" : "medium"}
        @closed=${(event: Event) => { if (event.target === event.currentTarget && (event.target as HTMLElement).isConnected) this.close(); }}>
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
    .rows {display:flex;flex-direction:column;flex:1;min-height:0;}
    .library { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding-block-end:var(--ha-space-3,12px); }
    h3 { font:var(--ha-font-body-m,inherit); margin:0 0 var(--ha-space-3,12px); }
    .grid { display:grid; gap:var(--ha-space-3,12px); grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr)); margin-block-end:var(--ha-space-4,16px); }
    button, input, summary {font:inherit; color:inherit; background:none; border:none; cursor:pointer;}
    input, ha-input-search {flex:none; margin:0 var(--ha-space-4,16px) var(--ha-space-3,12px);}
    input {cursor:text; background:var(--secondary-background-color);padding:var(--ha-space-3,12px);}
    .row, .choices button {display:flex;align-items:center;text-align:start;width:100%;min-height:48px;
      gap:var(--ha-space-4,16px);padding:var(--ha-space-2,8px) var(--ha-space-3,12px);}
    /* HA rows already include their own horizontal inset. Keep the grid gutter. */
    h3, .grid {margin-inline:var(--ha-space-3,12px);}
    .row {box-sizing:border-box;min-height:var(--ha-row-item-min-height,48px);padding-inline:var(--ha-space-4,16px);}
    /* Match ha-data-table's fixed header without nesting a second virtual scroller.
       The HA list keeps keyboard navigation and the dialog owns scroll restoration. */
    .columns {
      flex:none; --ha-row-item-min-height:56px;
      border-block-end:1px solid var(--divider-color);
    }
    .columns span {
      color:var(--primary-text-color);
      font-size:var(--ha-font-size-s,0.875rem);
      font-weight:var(--ha-font-weight-medium,500);
    }
    .columns + .library {--ha-row-item-min-height:var(--data-table-row-height,52px);font-variant-numeric:tabular-nums;}
    .columns + .library :is(.item + .item, .show-more) {border-block-start:var(--data-table-row-border-width,1px) solid var(--divider-color);}
    /* The scroller supplies the bottom inset. Grids already have an end margin. */
    .show-more {display:flex;justify-content:center;padding-inline:var(--ha-space-4,16px);}
    :not(.grid) + .show-more {padding-block-start:var(--ha-space-3,12px);}
    .show-more > * {scroll-margin-block:var(--ha-space-3,12px);}
    .show-more button {min-height:var(--ha-button-height,40px);padding-inline:var(--ha-space-4,16px);color:var(--primary-color);}
    .columns + .library .meta {color:var(--primary-text-color);}
    button.row:hover, .choices button:hover {background:var(--secondary-background-color);}
    .row .name, .row-text { flex:1; min-width:0; }
    .row-text { display:flex; flex-direction:column; }
    .row-text [slot=supporting-text] {
      color:var(--secondary-text-color); font-size:var(--ha-font-size-s,12px);
      overflow:hidden; white-space:nowrap; text-overflow:ellipsis;
    }
    .graphic, .meta { display:grid; place-items:center; position:relative; }
    .graphic {width:24px;flex:none;justify-items:start;}
    /* Keep one start column for mixed results. An empty preview costs no space. */
    .rows:has(.graphic ring-view-history-thumbnail[loaded]) .graphic {width:56px;}
    .graphic:has([loaded]) > :is(svg,ha-svg-icon) {visibility:hidden;}
    .graphic ring-view-history-thumbnail {visibility:hidden;}
    .graphic ring-view-history-thumbnail[loaded] {visibility:visible;inset-block:auto;aspect-ratio:16/9;width:100%;align-self:center;}
    .image {text-align:start; display:flex; flex-direction:column; min-width:0; gap:var(--ha-space-1,4px); padding:0;}
    .thumb {position:relative; width:100%; aspect-ratio:16/9; overflow:hidden; display:grid; place-items:center;
      border-radius:var(--ha-border-radius-md,var(--ha-card-border-radius)); background:var(--secondary-background-color);}
    .image:hover .thumb {outline:2px solid var(--primary-color);outline-offset:-2px}
    .name {overflow-wrap:anywhere}
    time {font-size:var(--ha-font-size-s)}
    svg {width:24px; height:24px;fill:currentColor;}
    summary {display:grid;place-items:center;min-height:44px;min-width:44px;list-style:none}
    summary::-webkit-details-marker {display:none}
    .choices {position:absolute;z-index:2;inset-inline-end:var(--ha-space-3,12px);width:max-content;
      max-height:60dvh;overflow:auto;background:var(--card-background-color,#fff);box-shadow:var(--ha-card-box-shadow,0 2px 8px #0003);}
    .library[aria-busy=true] {padding-block-end:0;display:flex;flex-direction:column;}
    .library[aria-busy=true] .message {flex:1;min-height:0;}
    hr {border:none;border-block-start:1px solid var(--divider-color);}
    [aria-current=true] {color:var(--primary-color);}
    [aria-current=true] ha-svg-icon {color:currentColor;}
    .message {display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:var(--ha-space-3,12px);padding:var(--ha-space-3,12px);}
    .message {box-sizing:border-box;min-height:100%;margin:0}
    .grid + .message {min-height:0}

    slot {display:contents;}
    .playback {position:relative;background:black;min-height:0; flex:1; display:flex; flex-direction:column}
    .playback > img {min-height:0;overflow:hidden; width:100%; object-fit:contain; background:black; flex:1;}
  `;
}
