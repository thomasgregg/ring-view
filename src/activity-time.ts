import { css, LitElement, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
import { localize } from "./localize";
import type { HomeAssistant } from "./types";
import {
  formatActivityTime,
  isRecordingTimestamp,
  resolveActivityTimestamp,
} from "./utilities/activity-time";

const REFRESH_INTERVAL_MS = 30_000;

@customElement("ring-view-activity-time")
export class RingViewActivityTime extends LitElement {
  public static styles = css`
    :host([dashboard]) {
      display: block;
      min-width: 0;
      color: rgba(255, 255, 255, 0.84);
      font-size: 12px;
      font-weight: 500;
      line-height: 16px;
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.82);
    }

    /* Keep a long localized age readable without shrinking the type or
       pushing the mode switch. Short cards retain the one-line ellipsis. */
    @container ring-view-inline (height >= 190px) {
      :host([dashboard]) span {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        white-space: normal;
        text-wrap: balance;
      }
    }

    :host(:not([dashboard])) span.recording::before {
      content: "";
      display: inline-block;
      width: 8px;
      height: 8px;
      margin-inline-end: 4px;
      border-radius: 50%;
      background: currentColor;
      vertical-align: middle;
    }

    span {
      display: block;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `;

  @property({ attribute: false }) public hass?: HomeAssistant;
  @property({ attribute: "entity-id" }) public entityId?: string;
  @property({ attribute: false }) public recordingTime?: number;
  private refreshTimer?: number;

  private get timestamp() {
    return this.hass && this.entityId
      ? resolveActivityTimestamp(this.hass, this.entityId)
      : this.recordingTime;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.requestUpdate();
  }

  public disconnectedCallback(): void {
    this.clearRefreshTimer();
    super.disconnectedCallback();
  }

  protected render() {
    const timestamp = this.timestamp;
    if (timestamp === undefined) return nothing;
    const recording = this.entityId ? this.hass && isRecordingTimestamp(this.hass, this.entityId)
      : this.recordingTime !== undefined;
    const display = formatActivityTime(this.hass, timestamp, Date.now(), Boolean(recording));
    const label = recording
      ? display.relative
      : localize(this.hass, "activity.relative", { time: display.relative });
    return html`<span class=${recording ? "recording" : nothing} aria-label=${display.accessible} title=${display.title}>${recording && customElements.get("ha-relative-time")
      ? html`<ha-relative-time .datetime=${new Date(timestamp)} format="short"></ha-relative-time>` : label}</span>`;
  }

  protected updated(): void {
    this.clearRefreshTimer();
    if (!this.isConnected) return;
    const timestamp = this.timestamp;
    if (timestamp === undefined) return;
    this.refreshTimer = window.setTimeout(() => {
      this.refreshTimer = undefined;
      this.requestUpdate();
      this.dispatchEvent(
        new CustomEvent("ring-view-activity-tick", {
          bubbles: true,
          composed: true,
        }),
      );
    }, REFRESH_INTERVAL_MS);
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimer === undefined) return;
    window.clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ring-view-activity-time": RingViewActivityTime;
  }
}
