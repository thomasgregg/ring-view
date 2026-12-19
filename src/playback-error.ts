import { mdiRefresh } from "@mdi/js";
import { html, nothing, type TemplateResult } from "lit";
import { localize } from "./localize";
import type { HomeAssistant } from "./types";

const labels = {
  unavailable: "viewer.badge_unavailable",
  live: "viewer.badge_disconnected",
  recording: "viewer.recording_unavailable_short",
} as const;

interface PlaybackErrorOptions {
  kind: keyof typeof labels;
  retry: () => void;
  detail?: string;
  alternate?: TemplateResult | typeof nothing;
}

// HA's stream badge describes live connections, not failed recordings. Use
// one non-interactive pill and the shared camera action for every player.
// Keep actions outside the live region so their labels aren't announced twice.
export function playbackError(hass: HomeAssistant | undefined, {
  kind, retry, detail, alternate,
}: PlaybackErrorOptions) {
  const offline = kind === "unavailable";
  return html`
    <div class="state-layer blocking-state playback-error ${offline ? "unavailable-state" : "error-state"}">
      <div class="state-card">
        <div class="state-title" data-status=${offline ? "unavailable" : "disconnected"}
          role=${offline ? "status" : "alert"} aria-atomic="true"
          aria-describedby=${detail ? "playback-detail" : nothing}>${localize(hass, labels[kind])}</div>
        ${detail ? html`<div id="playback-detail" class="state-detail">${detail}</div>` : nothing}
        <div class="state-actions">
          <button class="action-button camera-control primary" type="button" @click=${retry}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${mdiRefresh}></path></svg>
            <span>${localize(hass, "common.retry")}</span>
          </button>
          ${alternate}
        </div>
      </div>
    </div>
  `;
}
