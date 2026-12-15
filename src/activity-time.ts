import { mdiHistory, mdiPulse } from "@mdi/js";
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

    svg {
      width: 15px;
      height: 15px;
      flex: none;
      fill: currentColor;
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
  @property({ type: Boolean }) public dashboard = false;
  private refreshTimer?: number;

  public connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.requestUpdate();
  }

  public disconnectedCallback(): void {
    this.clearRefreshTimer();
    super.disconnectedCallback();
  }

  protected render() {
    const timestamp = this.hass && this.entityId
      ? resolveActivityTimestamp(this.hass, this.entityId)
      : undefined;
    if (timestamp === undefined) return nothing;
    const recording = this.hass && this.entityId && isRecordingTimestamp(this.hass, this.entityId);
    const display = formatActivityTime(this.hass, timestamp, Date.now(), Boolean(recording));
    if (this.dashboard) {
      const label = recording
        ? display.relative
        : localize(this.hass, "activity.relative", { time: display.relative });
      return html`<span aria-label=${display.accessible} title=${display.title}>${label}</span>`;
    }
    return html`
      <svg viewBox="0 0 24 24" aria-hidden="true" class=${recording ? "history" : "activity"}>
        <path d=${recording ? mdiHistory : mdiPulse}></path>
      </svg>
      <span aria-label=${display.accessible} title=${display.title}>
        ${display.relative}
      </span>
    `;
  }

  protected updated(): void {
    this.clearRefreshTimer();
    if (!this.isConnected) return;
    const timestamp = this.hass && this.entityId
      ? resolveActivityTimestamp(this.hass, this.entityId)
      : undefined;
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
