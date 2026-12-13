import { mdiHistory, mdiPulse } from "@mdi/js";
import { css, LitElement, html, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";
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
  private refreshTimer?: number;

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
