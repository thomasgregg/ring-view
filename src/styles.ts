import { css } from "lit";

const pictureStyles = css`
  .picture-return, .picture-badge {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    background: rgba(0, 0, 0, 0.48);
  }

  .picture-return {
    inset: 0;
    width: 100%;
    border: 0;
    gap: 8px;
    padding: 12px;
    font: inherit;
    cursor: pointer;
  }

  .picture-return:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: -4px;
  }

  .picture-badge {
    inset: 10px 10px auto auto;
    border-radius: 50%;
    width: 44px;
    height: 44px;
    pointer-events: none;
  }

  .picture-return svg, .picture-badge svg {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    fill: currentColor;
  }
`;

// Use the same pill for preview age, recording age and stream state.
// Its intrinsic width must never influence the center column.
const badgeStyles = css`
  .header-copy {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 4px;
    min-width: 0;
  }

  .camera-identity {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-self: start;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    text-align: start;
    pointer-events: none;
  }

  /* The unboxed title starts at the badge content, inside its curved edge. */
  .header-copy .camera-identity :is(.name, h2) {
    margin: 0;
    padding: 0;
    font-size: 15px;
    line-height: 20px;
    font-weight: 600;
    color: #fff;
    text-shadow: 0 1px 4px #000d;
  }

  .header-copy .camera-identity:has(.media-badge) :is(.name, h2) {
    margin-inline-start: 9px;
    margin-bottom: 3px;
  }

  .media-badge {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: 6px;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    height: 24px;
    padding: 0 9px;
    border-radius: 14px;
    background: rgba(0, 0, 0, 0.55);
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
    color: #fff;
    font-size: 12px;
    font-weight: 500;
    line-height: 16px;
    white-space: nowrap;
    pointer-events: none;
  }

  @media (hover: hover) {
    ring-view-activity-time.media-badge { pointer-events: auto; }
  }

  @media (forced-colors: active) {
    .media-badge { border: 1px solid CanvasText; }
  }
`;

export const cardStyles = css`
  :host {
    --ring-view-focus-color: rgba(255, 255, 255, 0.92);
    display: block;
    min-width: 0;
    height: 100%;
  }

  ha-card {
    display: block;
    position: relative;
    height: 100%;
    min-height: 120px;
    min-width: 0;
    overflow: hidden;
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--ha-card-background, var(--card-background-color, #fff));
    box-shadow: var(--ha-card-box-shadow, none);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  ha-card.interactive {
    cursor: default;
  }

  ha-card.safe-preview {
    cursor: default;
  }

  .inline-shell {
    position: relative;
    isolation: isolate;
    width: 100%;
    height: 100%;
    min-height: 120px;
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
    background: #000;
  }

  :host([layout="grid"]):not([intrinsic-grid-height]) .inline-shell {
    aspect-ratio: auto;
  }

  :host([layout="grid"][intrinsic-grid-height]),
  :host([layout="grid"][intrinsic-grid-height]) ha-card,
  :host([layout="grid"][intrinsic-grid-height]) .inline-shell {
    height: auto;
  }

  .preview {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    min-height: 120px;
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
    outline: none;
    background: #000;
  }

  :host([layout="grid"]):not([intrinsic-grid-height]) .preview {
    aspect-ratio: auto;
  }

  :host([layout="grid"][intrinsic-grid-height]) .preview {
    height: auto;
  }

  .preview:has(.camera-identity) .header-copy::before {
    content: "";
    position: absolute;
    inset: -12px -48px -16px -16px;
    background: radial-gradient(ellipse at 30% 25%, #0008, transparent 75%);
    pointer-events: none;
    z-index: -1;
  }
  .preview .header-copy { isolation: isolate; }

  .preview:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: -3px;
  }

  .preview:active::after {
    content: "";
    position: absolute;
    inset: 0;
    background: rgba(255, 255, 255, 0.08);
    pointer-events: none;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: var(--ring-view-fit-mode, cover);
    display: block;
    background: #000;
  }

  .placeholder {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    box-sizing: border-box;
    color: rgba(255, 255, 255, 0.88);
    background: linear-gradient(145deg, #202a31, #11171b);
    text-align: center;
    font-size: 14px;
  }

  ${badgeStyles}

  .header-copy {
    position: absolute;
    inset: 12px auto auto 16px;
    max-width: calc(100% - 76px);
  }

  .name {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    color: var(--ha-picture-card-text-color, #fff);
    background: none;
    font-size: var(--ha-font-size-l, 16px);
    font-weight: 500;
    line-height: 20px;
    text-overflow: ellipsis;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.82);
    white-space: nowrap;
    pointer-events: none;
  }

  ${pictureStyles}

  .ring-alert {
    position: absolute;
    inset: auto 12px 12px;
    display: flex;
    min-height: 42px;
    align-items: center;
    justify-content: center;
    gap: 9px;
    padding: 7px 13px;
    box-sizing: border-box;
    border: 1px solid rgba(255, 255, 255, 0.42);
    border-radius: 999px;
    color: #fff;
    background: rgba(198, 40, 40, 0.9);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
    font-size: 14px;
    font-weight: 600;
    line-height: 18px;
    pointer-events: none;
  }

  .ring-alert svg {
    width: 20px;
    height: 20px;
    flex: 0 0 auto;
    fill: currentColor;
  }

  @media (prefers-reduced-motion: reduce) {
    .preview:active::after {
      display: none;
    }
  }
`;

export const dialogStyles = css`
  ${pictureStyles}

  :host([inline]) .dialog[inert] {
    opacity: 0;
    pointer-events: none;
  }

  :host([inline]) .picture-return {
    background: #000;
  }

  :host {
    --ring-view-control-size: 44px;
    --ring-view-primary-size: 48px;
    --ring-view-action-color: var(--primary-color, #03a9f4);
    --ring-view-action-text: var(--text-primary-color, #fff);
    --ring-view-control-surface: rgba(0, 0, 0, 0.3);
    --ring-view-control-lift-top: rgba(255, 255, 255, 0.08);
    --ring-view-control-lift-bottom: rgba(255, 255, 255, 0.045);
    --ring-view-action-surface: rgba(0, 0, 0, 0.48);
    --ring-view-message-surface: rgba(10, 10, 10, 0.78);
    --ring-view-focus-color: rgba(255, 255, 255, 0.92);
    --ring-view-live-color: #ff3b30;
    --ring-view-ring-color: #ffb020;
    --ring-view-success-color: #50d890;
    --ring-view-error-color: #ff6b6b;
    position: fixed;
    inset: 0;
    z-index: 999;
    display: none;
    min-width: 0;
    color: var(--primary-text-color, #212121);
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
  }

  :host([open]) {
    display: block;
  }

  /* A loaded poster and HA's own controls can set visibility:visible.
     Clip the entire composited layer while leaving its video connected. */
  :host([minimized]) {
    visibility: hidden;
    opacity: 0;
    clip-path: inset(100%);
    pointer-events: none;
  }

  .dialog:focus {
    outline: none;
  }

  .backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.58);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
  }

  .dialog {
    position: absolute;
    inset: 50% auto auto 50%;
    display: flex;
    width: min(
      1180px,
      calc(100vw - 32px),
      var(--ring-view-dialog-height-limited-width, 1180px)
    );
    max-height: calc(100dvh - 32px);
    min-width: 0;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: var(--ha-dialog-border-radius, var(--ha-card-border-radius, 20px));
    background: #000;
    box-shadow: var(--ha-dialog-box-shadow, 0 24px 72px rgba(0, 0, 0, 0.48));
    transform: translate(-50%, -50%);
  }

  .header {
    position: absolute;
    inset: 0 0 auto;
    z-index: 5;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: start;
    min-height: 72px;
    padding: 14px 16px 18px 20px;
    box-sizing: border-box;
    gap: 12px;
    background: linear-gradient(rgba(0, 0, 0, 0.7), transparent);
    pointer-events: none;
  }

  ${badgeStyles}

  .header-copy {
    grid-column: 1;
    grid-row: 1;
    container: viewer-title / inline-size;
    position: relative;
    max-width: 100%;
  }

  :host(:not([inline])) .media-badge {
    height: 28px;
    padding: 0 10px;
    font-size: 13px;
    line-height: 18px;
  }

  .media-badge > span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .media-badge[data-status]::before {
    content: "";
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: 50%;
    background: currentColor;
  }

  .media-badge[data-status="live"]::before { background: #15c766; }
  .media-badge[data-status="disconnected"]::before { background: #ff6259; }

  @media (prefers-reduced-motion: no-preference) {
    .media-badge:is([data-status="connecting"], [data-status="reconnecting"], [data-status="loading"])::before {
      animation: badge-pulse 1.4s ease-in-out infinite;
    }
  }

  @keyframes badge-pulse {
    50% { opacity: 0.4; }
  }

  h2 {
    /* Keep glyph rasterization stable when live media changes compositing. */
    transform: translateZ(0);
    min-width: 0;
    margin: 0;
    max-width: 100%;
    overflow: hidden;
    color: #fff;
    font-size: var(--ha-font-size-xl, 20px);
    font-weight: 500;
    line-height: 28px;
    text-overflow: ellipsis;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.72);
    white-space: nowrap;
  }

  .header-actions {
    grid-column: 3;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-self: end;
    min-height: var(--ring-view-control-size);
    gap: 8px;
    overflow: visible;
    background: transparent;
    pointer-events: auto;
  }

  .camera-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ring-indicator {
    width: var(--ring-view-control-size);
    height: var(--ring-view-control-size);
    display: inline-grid;
    place-items: center;
    flex: 0 0 auto;
    border-radius: 50%;
    color: var(--ring-view-ring-color);
    background: var(--ring-view-control-surface);
    box-shadow: none;
    pointer-events: none;
  }

  .ring-indicator svg {
    width: 22px;
    height: 22px;
    animation: ring-once 550ms ease-out 1;
  }

  button {
    font: inherit;
  }

  .icon-button {
    position: relative;
    width: var(--ring-view-control-size);
    height: var(--ring-view-control-size);
    display: inline-grid;
    place-items: center;
    flex: 0 0 auto;
    padding: 0;
    border: 0;
    border-radius: 50%;
    color: #fff;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color 140ms ease, opacity 140ms ease;
  }

  .snapshot-action,
  .chrome-action {
    background: var(--ring-view-control-surface);
  }

  .icon-button::before,
  .mode-button::before {
    content: "";
    position: absolute;
    inset: 4px;
    z-index: 0;
    border-radius: 50%;
    background: transparent;
    transition: background 140ms ease, box-shadow 140ms ease, transform 100ms ease;
  }

  .icon-button > svg,
  .mode-button > svg,
  .mode-button > .mode-icon-live {
    position: relative;
    z-index: 1;
  }

  .icon-button:hover:not(:disabled)::before,
  .mode-button:hover::before {
    background: rgba(255, 255, 255, 0.13);
  }

  .icon-button:active:not(:disabled)::before,
  .mode-button:active::before {
    background: rgba(255, 255, 255, 0.18);
    transform: scale(0.92);
  }

  .icon-button:disabled {
    color: rgba(255, 255, 255, 0.38);
    cursor: default;
  }

  .icon-button:disabled:hover:not(.chrome-action) {
    background: transparent;
  }

  .icon-button:disabled::before {
    background: transparent;
  }

  .snapshot-action.working svg {
    animation: spin 0.85s linear infinite;
  }

  .snapshot-action.success {
    color: var(--ring-view-success-color);
  }

  .snapshot-action.success::before {
    background: rgba(22, 128, 75, 0.28);
  }

  .snapshot-action.error {
    color: var(--ring-view-error-color);
  }

  .snapshot-action.error::before {
    background: rgba(166, 35, 35, 0.34);
  }

  .icon-button:focus-visible,
  .mode-button:focus-visible,
  .action-button:focus-visible {
    outline: none;
  }

  .icon-button:focus-visible::before,
  .mode-button:focus-visible::before {
    box-shadow: 0 0 0 3px var(--ring-view-focus-color);
  }

  svg {
    width: 24px;
    height: 24px;
    fill: currentColor;
  }

  .body {
    position: relative;
    display: block;
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
    background: #000;
  }

  .mode-switch {
    grid-column: 2;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-self: center;
    min-height: var(--ring-view-control-size);
    gap: 0;
    overflow: visible;
    border-radius: 28px;
    background: var(--ring-view-control-surface);
    pointer-events: auto;
  }

  .mode-button {
    position: relative;
    display: inline-grid;
    width: var(--ring-view-control-size);
    height: var(--ring-view-control-size);
    flex: 0 0 auto;
    padding: 0;
    place-items: center;
    border: 0;
    border-radius: 50%;
    color: #fff;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .mode-button:hover {
    color: #fff;
    background: transparent;
  }

  .mode-button[aria-selected="true"] {
    color: #fff;
    background: transparent;
  }

  .mode-button[aria-selected="true"]::before,
  .icon-button.pip-action[aria-pressed="true"]::before {
    background: rgba(255, 255, 255, 0.17);
  }

  .mode-button[aria-selected="true"]:hover::before,
  .icon-button.pip-action[aria-pressed="true"]:hover::before {
    background: rgba(255, 255, 255, 0.22);
  }

  .mode-button.live[aria-selected="true"] {
    color: #fff;
    background: transparent;
  }

  .mode-button svg {
    width: 20px;
    height: 20px;
  }

  .mode-button .mode-icon-live {
    width: 17px;
    height: 17px;
    border-radius: 50%;
    background: var(--ring-view-live-color);
    box-shadow: none;
  }

  .media-frame {
    position: relative;
    width: 100%;
    min-width: 0;
    min-height: min(56.25vw, 360px);
    max-height: calc(100dvh - 32px);
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
    background: #000;
  }

  .poster,
  ring-view-native-camera-adapter,
  ring-view-ring-webrtc-player,
  .video-fallback {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    object-fit: var(--ring-view-fit-mode, cover);
  }

  .poster,
  .video-fallback {
    background: #000;
  }

  ring-view-native-camera-adapter {
    background: transparent;
  }

  ring-view-native-camera-adapter.pending,
  ring-view-ring-webrtc-player.pending {
    opacity: 0.01;
  }

  .video-fallback.pending {
    opacity: 0;
  }

  .initial-start-surface {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .initial-start-surface:hover {
    background: rgba(255, 255, 255, 0.035);
  }

  .initial-start-surface:active {
    background: rgba(255, 255, 255, 0.07);
  }

  .initial-start-surface:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: -4px;
  }

  .visitor-controls {
    position: absolute;
    z-index: 7;
    inset: auto 16px 72px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    pointer-events: none;
  }

  .visitor-action-dock {
    display: flex;
    height: var(--ring-view-primary-size);
    max-width: 100%;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 0;
    overflow: visible;
    border: 0;
    border-radius: 0;
    color: #fff;
    background: transparent;
    box-shadow: none;
    pointer-events: none;
  }

  .visitor-action {
    position: relative;
    box-sizing: border-box;
    height: var(--ring-view-primary-size);
    min-height: var(--ring-view-primary-size);
    display: inline-flex;
    min-width: var(--ring-view-primary-size);
    align-items: center;
    justify-content: center;
    --action-gap: 8px;
    --action-icon-size: 23px;
    gap: var(--action-gap);
    padding: 0 16px;
    overflow: hidden;
    border: 0;
    border-radius: 999px;
    color: #fff;
    background-color: var(--ring-view-control-surface);
    font-size: 15px;
    font-weight: 600;
    line-height: 20px;
    white-space: nowrap;
    cursor: pointer;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    pointer-events: auto;
    transition: color 140ms ease, opacity 140ms ease, transform 100ms ease;
  }

  .visitor-action::before {
    content: "";
    position: absolute;
    inset: 4px;
    z-index: 0;
    border-radius: calc((var(--ring-view-primary-size) - 8px) / 2);
    background: transparent;
    transition: background 140ms ease, box-shadow 140ms ease, transform 100ms ease;
  }

  .visitor-action > * {
    position: relative;
    z-index: 2;
  }

  .visitor-action > span {
    min-width: 0;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .visitor-action:hover:not(:disabled)::before {
    background: rgba(255, 255, 255, 0.13);
  }

  .visitor-action:active:not(:disabled)::before {
    transform: scale(0.97);
  }

  .door-action:active::before {
    transform: none;
  }

  .visitor-action:focus-visible {
    z-index: 2;
    outline: none;
  }

  .visitor-action:focus-visible::before {
    box-shadow: 0 0 0 3px var(--ring-view-focus-color);
  }

  .visitor-action:disabled {
    color: rgba(255, 255, 255, 0.4);
    cursor: default;
  }

  .visitor-action:disabled::before {
    background: transparent;
  }

  .visitor-action svg {
    width: var(--action-icon-size);
    height: var(--action-icon-size);
    flex: 0 0 auto;
  }

  .talk-action.active {
    color: var(--ring-view-action-text);
  }

  .visitor-action.talk-action.active::before,
  .visitor-action.talk-action.active:hover::before,
  .visitor-action.door-action.working::before {
    background: var(--ring-view-action-color);
  }

  .visitor-action-dock.icon-only .visitor-action {
    width: var(--ring-view-primary-size);
    min-width: var(--ring-view-primary-size);
    max-width: var(--ring-view-primary-size);
    gap: 0;
    padding: 0;
  }

  .door-action-copy {
    display: inline-flex;
    min-width: 0;
    flex-direction: column;
    align-items: flex-start;
    overflow: hidden;
  }

  .door-action-copy > span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .door-contact-state {
    color: rgba(255, 255, 255, 0.58);
    font-size: 10px;
    font-weight: 500;
    line-height: 12px;
  }

  .door-action.contact-open {
    color: var(--ring-view-ring-color);
  }

  .door-action.contact-open::before {
    background: rgba(255, 176, 32, 0.2);
  }

  .door-action.contact-open:disabled {
    color: #fff;
  }

  .door-action::after {
    content: "";
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 4px;
    right: 4px;
    z-index: 1;
    width: auto;
    border-radius: calc((var(--ring-view-primary-size) - 8px) / 2);
    background: var(--ring-view-action-color);
    clip-path: inset(0 100% 0 0);
    pointer-events: none;
  }

  .door-action.holding::after {
    animation: door-hold 1600ms linear forwards;
  }

  .door-action.holding {
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
  }

  .door-action.working {
    color: var(--ring-view-action-text);
  }

  .door-action.working svg {
    animation: spin 0.85s linear infinite;
  }

  .door-action.success {
    color: var(--ring-view-success-color);
  }

  .door-action.success::before {
    background: rgba(38, 145, 91, 0.24);
  }

  .door-action.error {
    color: #fff;
  }

  .door-action.error::before {
    background: rgba(199, 51, 51, 0.62);
  }

  .state-layer {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    box-sizing: border-box;
    color: #fff;
    background: rgba(0, 0, 0, 0.28);
    text-align: center;
    z-index: 2;
  }

  .state-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: min(440px, 100%);
  }

  .doorbell-alert-layer {
    z-index: 6;
    background: transparent;
    pointer-events: none;
  }

  .doorbell-alert-layer .state-actions {
    pointer-events: auto;
  }

  .state-title {
    font-size: 16px;
    font-weight: 600;
    line-height: 22px;
  }

  .state-detail {
    color: rgba(255, 255, 255, 0.78);
    font-size: 13px;
    line-height: 19px;
  }

  .state-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }

  .action-button {
    min-height: var(--ring-view-control-size);
    padding: 0 16px;
    border: 0;
    border-radius: calc(var(--ring-view-control-size) / 2);
    color: #fff;
    background: var(--ring-view-action-surface);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .action-button:hover {
    background-color: rgba(0, 0, 0, 0.64);
  }

  .action-button:focus-visible {
    outline: 3px solid var(--ring-view-focus-color);
    outline-offset: 3px;
  }

  .play-recording {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .play-recording svg {
    width: 20px;
    height: 20px;
  }

  .play-layer {
    background: rgba(0, 0, 0, 0.18);
  }

  .action-button.primary {
    background: var(--ring-view-action-surface);
  }

  .mode-switch,
  .ring-indicator,
  .snapshot-action,
  .chrome-action,
  .visitor-action,
  .action-button {
    background-image: linear-gradient(
      180deg,
      var(--ring-view-control-lift-top),
      var(--ring-view-control-lift-bottom)
    );
    backdrop-filter: blur(16px) saturate(120%);
    -webkit-backdrop-filter: blur(16px) saturate(120%);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes door-hold {
    from {
      clip-path: inset(0 100% 0 0);
    }
    to {
      clip-path: inset(0);
    }
  }

  @keyframes ring-once {
    0%,
    100% {
      transform: rotate(0);
    }
    25% {
      transform: rotate(10deg);
    }
    55% {
      transform: rotate(-9deg);
    }
    80% {
      transform: rotate(4deg);
    }
  }

  @media (max-width: 600px) {
    :host {
      --ring-view-control-size: 48px;
    }

    .dialog {
      inset: 0;
      width: 100vw;
      height: 100dvh;
      max-height: none;
      border-radius: 0;
      transform: none;
      border: 0;
    }

    .header {
      --ring-view-camera-action-offset: 0px;
      display: block;
      min-height: calc(64px + env(safe-area-inset-top));
      padding: calc(10px + env(safe-area-inset-top))
        calc(10px + env(safe-area-inset-right)) 14px
        calc(16px + env(safe-area-inset-left));
    }

    .header.camera-actions-one {
      --ring-view-camera-action-offset: calc(var(--ring-view-control-size) + 8px);
    }

    .header.camera-actions-two {
      --ring-view-camera-action-offset: calc(2 * var(--ring-view-control-size) + 16px);
    }

    .header-copy {
      position: absolute;
      top: calc(12px + env(safe-area-inset-top));
      right: calc(
        176px + var(--ring-view-camera-action-offset)
        + env(safe-area-inset-right)
      );
      left: calc(16px + env(safe-area-inset-left));
    }

    .mode-switch {
      position: absolute;
      top: calc(10px + env(safe-area-inset-top));
      right: calc(
        68px + var(--ring-view-camera-action-offset)
        + env(safe-area-inset-right)
      );
      transform: none;
    }

    .header-actions {
      position: absolute;
      top: calc(10px + env(safe-area-inset-top));
      right: calc(10px + env(safe-area-inset-right));
      display: flex;
      min-height: var(--ring-view-control-size);
      gap: 8px;
      background: transparent;
    }

    .camera-actions {
      display: flex;
    }

    .header-actions .chrome-action {
      position: relative;
      inset: auto;
      background-color: var(--ring-view-control-surface);
    }

    .body {
      width: 100%;
      height: 100%;
    }

    .media-frame {
      top: 50%;
      min-height: 180px;
      max-height: none;
      transform: translateY(-50%);
    }

    .visitor-controls {
      right: max(8px, env(safe-area-inset-right));
      bottom: max(64px, calc(56px + env(safe-area-inset-bottom)));
      left: max(8px, env(safe-area-inset-left));
    }

    .visitor-action {
      --action-gap: 7px;
      font-size: 14px;
    }
  }

  @media (max-width: 600px) and (orientation: portrait) {
    :host(:not([inline])) {
      --ring-view-control-lift-top: rgba(255, 255, 255, 0.14);
      --ring-view-control-lift-bottom: rgba(255, 255, 255, 0.09);
    }

  }

  @media (max-height: 500px) and (orientation: landscape) {
    .dialog {
      inset: 0;
      width: 100vw;
      height: 100dvh;
      max-height: none;
      border: 0;
      border-radius: 0;
      transform: none;
    }

    .header {
      min-height: calc(64px + env(safe-area-inset-top));
      padding: calc(10px + env(safe-area-inset-top))
        calc(10px + env(safe-area-inset-right)) 14px
        calc(16px + env(safe-area-inset-left));
    }

    .body {
      position: relative;
      flex: 1 1 auto;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }

    .media-frame {
      top: 0;
      height: 100%;
      min-height: 0;
      max-height: none;
      aspect-ratio: auto;
      transform: none;
    }

    .visitor-controls {
      right: max(8px, env(safe-area-inset-right));
      bottom: max(72px, calc(64px + env(safe-area-inset-bottom)));
      left: max(8px, env(safe-area-inset-left));
    }
  }

  @media (max-width: 340px) {
    .visitor-action {
      --action-gap: 6px;
      font-size: 13px;
    }
  }

  @media (max-width: 319px) {
    .visitor-action {
      min-width: var(--ring-view-primary-size);
      padding-inline: 8px;
    }

    .visitor-action > span {
      display: none;
    }

    .talk-action,
    .door-action {
      width: var(--ring-view-primary-size);
      min-width: var(--ring-view-primary-size);
      max-width: var(--ring-view-primary-size);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .talk-action.active {
      transform: none;
    }

    .ring-indicator svg {
      animation: none;
    }

    .icon-button,
    .icon-button::before,
    .mode-button::before,
    .visitor-action,
    .visitor-action::before {
      transition: none;
    }

    .door-action.holding::after,
    .door-action.working svg,
    .snapshot-action.working svg {
      animation: none;
    }

    .door-action.holding::after {
      width: auto;
      animation: none;
      clip-path: inset(0);
    }
  }

  @media (forced-colors: active) {
    .mode-switch,
    .ring-indicator,
    .snapshot-action,
    .chrome-action,
    .visitor-action,
    .status-note,
    .action-button {
      border: 1px solid ButtonText;
      color: ButtonText;
      background: ButtonFace;
      forced-color-adjust: none;
    }

    .icon-button:focus-visible::before,
    .mode-button:focus-visible::before,
    .visitor-action:focus-visible::before {
      box-shadow: 0 0 0 3px Highlight;
    }

    .icon-button:focus-visible,
    .mode-button:focus-visible,
    .visitor-action:focus-visible {
      outline: 3px solid Highlight;
      outline-offset: -4px;
      forced-color-adjust: none;
    }

    .mode-button[aria-selected="true"] {
      color: HighlightText;
    }

    .visitor-action.talk-action.active,
    .visitor-action.door-action.working {
      color: HighlightText;
    }

    .mode-button[aria-selected="true"]::before,
    .visitor-action.talk-action.active::before,
    .visitor-action.talk-action.active:hover::before,
    .visitor-action.door-action.working::before,
    .door-action.holding::after {
      background: Highlight;
      forced-color-adjust: none;
    }

    .mode-button .mode-icon-live {
      background: LinkText;
      forced-color-adjust: none;
    }

    .ring-indicator {
      color: LinkText;
      forced-color-adjust: none;
    }
  }

  :host([inline]) {
    position: relative;
    inset: auto;
    z-index: auto;
    display: block;
    width: 100%;
    height: 100%;
    min-height: 120px;
  }

  :host([inline]) .dialog {
    position: relative;
    inset: auto;
    width: 100%;
    height: 100%;
    max-height: none;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    transform: none;
  }

  :host([inline]) .body {
    width: 100%;
    height: 100%;
    container-name: ring-view-inline;
    container-type: size;
  }

  :host([inline]) .media-frame {
    top: auto;
    width: 100%;
    height: 100%;
    min-height: 120px;
    max-height: none;
    transform: none;
  }

  :host([inline]) .header {
    --ring-view-header-actions-width: var(--ring-view-control-size);
    display: grid;
    grid-template-columns:
      minmax(0, 1fr) auto
      minmax(var(--ring-view-header-actions-width), 1fr);
    min-height: 64px;
    padding: 10px 10px 14px;
    background: linear-gradient(#000c, transparent);
  }

  :host([inline]) button {
    scroll-margin-block-start: calc(var(--header-height, 0px) + var(--safe-area-inset-top, 0px));
  }

  :host([inline]) .header.camera-actions-one {
    --ring-view-header-actions-width: calc(
      2 * var(--ring-view-control-size) + 8px
    );
  }

  :host([inline]) .header.camera-actions-two {
    --ring-view-header-actions-width: calc(
      3 * var(--ring-view-control-size) + 16px
    );
  }

  :host([inline]) .header-copy {
    position: relative;
    inset: auto;
    margin-inline-start: 6px;
  }

  :host([inline]) .mode-switch {
    position: static;
    transform: none;
  }

  :host([inline]) .header-actions {
    position: static;
    display: flex;
    width: auto;
    min-height: var(--ring-view-control-size);
    flex-direction: row;
    gap: 8px;
    background: transparent;
    transform: none;
  }

  :host([inline]) .camera-actions {
    display: flex;
  }

  :host([inline]) .header-actions .expand {
    position: relative;
    inset: auto;
    background-color: var(--ring-view-control-surface);
  }

  :host([inline]) h2 {
    font-size: var(--ha-font-size-l, 16px);
    line-height: 20px;
  }

  :host([inline]) .visitor-controls {
    right: 8px;
    bottom: 8px;
    left: 8px;
  }

  :host([inline]) .state-layer.with-visitor-controls {
    padding: 64px 16px;
  }

  :host([inline]) .state-layer.with-visitor-controls .state-card {
    width: auto;
    max-width: 100%;
    flex-direction: row;
    justify-content: center;
    gap: 10px;
  }

  :host([inline]) .doorbell-alert-layer.with-visitor-controls .state-card {
    flex-direction: column;
    gap: 8px;
  }

  /* Reserve the exact utility width. Keep the tabs centered until the
     actions need more room, then let the title column yield first. */
  :host .header.has-pip {
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content minmax(max-content, 1fr);
    gap: 8px;
  }

  :host .header.has-pip :is(.header-actions, .mode-switch) {
    position: static;
    transform: none;
  }

  :host .header.has-pip .header-copy {
    position: relative;
    inset: auto;
  }

  /* Keep the switch centered on phone-sized square cards. When the third
     action would displace it, put PiP directly below Expand. */
  @container ring-view-inline (320px <= width < 430px) and (height >= 190px) {
    :host([inline]) .header.has-pip.camera-actions-two {
      --ring-view-header-actions-width: calc(2 * var(--ring-view-control-size) + 8px);
    }
    :host([inline]) .header.has-pip.camera-actions-two .camera-actions .pip-action {
      position: absolute;
      inset: calc(100% + 6px) auto auto calc(100% + 8px);
    }
  }

  @container ring-view-inline (320px <= width < 340px) and (height >= 190px) {
    :host([inline]) .header { --ring-view-control-size: 44px; }
  }

  /* Width alone chooses the anchor, independent of status and locale. */
  @container viewer-title (width < 96px) {
    .header-copy .camera-identity .media-badge { font-size: 11px; gap: 4px; padding-inline: 5px; }
    .header-copy .camera-identity:has(.media-badge) :is(.name, h2) {
      margin-inline-start: 5px;
      font-size: 14px;
    }
  }
  @container viewer-title (width < 52px) {
    .header-copy .camera-identity {
      position: absolute;
      inset: calc(var(--ring-view-control-size) + 4px) auto auto 0;
      width: max-content;
      max-width: 180px;
    }
  }

  :host .header.has-pip .camera-actions {
    position: relative;
  }

  /* A bell must never move a button under a finger as the alert arrives. */
  :host .header.has-pip .ring-indicator {
    position: absolute;
    z-index: 2;
    inset: -4px auto auto -4px;
    width: 20px;
    height: 20px;
    background-color: var(--ring-view-message-surface);
  }

  .header.has-pip .ring-indicator svg {
    width: 14px;
    height: 14px;
  }

  /* Match painted bounds, not only the 24px SVG view boxes. The camera
     path spans y=2..20. Its centre sits one unit above the other glyphs. */
  .snapshot-camera svg {
    transform: translateY(1px);
  }

  .pip-action svg {
    width: 22px;
    height: 22px;
  }

  @media (forced-colors: active) {
    :host .header.has-pip .pip-action[aria-pressed="true"] {
      background: Highlight;
      color: HighlightText;
    }
  }

  /* Five 48px controls fit at 280px by reclaiming the empty title
     column and tightening only the gaps. Scale together below that. */
  @container ring-view-inline (width < 320px) {
    :host([inline]) .header.has-pip.camera-actions-two {
      --ring-view-control-size: min(44px, calc((100cqw - 36px) / 5));
      grid-template-columns: max-content max-content;
      justify-content: space-between;
      padding-inline: 8px;
      gap: 4px;
    }

    :host([inline]) .header.has-pip.camera-actions-two .header-copy {
      position: absolute;
      inset: 10px auto auto 8px;
      width: 0;
    }

    :host([inline]) .header.has-pip.camera-actions-two .mode-switch {
      grid-column: 1;
    }

    :host([inline]) .header.has-pip.camera-actions-two .header-actions {
      grid-column: 2;
    }
  }

  @media (max-width: 600px) {
    @container ring-view-inline (width < 320px) {
      :host([inline]) .header.has-pip.camera-actions-two {
        --ring-view-control-size: min(48px, calc((100cqw - 36px) / 5));
      }
    }
  }

  /* A narrow dashboard column can still use the desktop font size. */
  @container ring-view-inline (min-width: 320px) and (width < 344px) {
    :host([inline]) .visitor-action-dock:not(.icon-only) .visitor-action {
      padding-inline: 10px;
    }
  }

  @container ring-view-inline (max-width: 319px) {
    :host([inline]) .visitor-action {
      width: var(--ring-view-primary-size);
      min-width: var(--ring-view-primary-size);
      max-width: var(--ring-view-primary-size);
      gap: 0;
      padding-inline: 8px;
    }

    :host([inline]) .visitor-action > span {
      display: none;
    }
  }

  @container ring-view-inline (max-height: 144px) {
    :host([inline]) .media-badge {
      height: 20px;
    }
  }

  @container ring-view-inline (max-height: 220px) {
    :host([inline]) .blocking-state {
      place-items: center;
      padding: 64px 12px 8px;
    }

    :host([inline]) .blocking-state .state-card {
      gap: 6px;
    }

    :host([inline]) .blocking-state .state-title {
      font-size: 14px;
      line-height: 18px;
    }

    :host([inline]) .blocking-state .state-detail {
      display: none;
    }

    :host([inline]) .blocking-state .action-button {
      min-height: 40px;
      padding-inline: 14px;
    }

    :host([inline]) .body:has(.state-layer.with-visitor-controls) .visitor-controls {
      visibility: hidden;
      pointer-events: none;
    }
  }

  /* Expanded playback has its own toolbar. Size the media independently
     from the two equal side tracks so PiP can arrive without moving tabs. */
  :host(:not([inline])) .dialog {
    --viewer-header-height: 68px;
    flex-direction: column;
    container: viewer / inline-size;
  }

  :host(:not([inline])) .media-frame {
    min-height: 0;
    max-height: calc(100dvh - 34px - var(--viewer-header-height));
  }

  .viewer-header {
    --ring-view-focus-color: var(--primary-color, #039be5);
    --toolbar-surface: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
    --toolbar-inset: max(10px, env(safe-area-inset-left), env(safe-area-inset-right));
    position: relative;
    z-index: 10;
    display: grid;
    grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
    gap: 8px;
    align-items: center;
    box-sizing: border-box;
    flex: none;
    height: var(--viewer-header-height);
    padding-inline: var(--toolbar-inset);
    background: var(--toolbar-surface);
    color: var(--primary-text-color, #212121);
  }

  .viewer-heading, .viewer-actions {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 8px;
  }

  .viewer-actions { justify-content: flex-end; }

  .viewer-heading h2 {
    color: inherit;
    text-shadow: none;
    line-height: 26px;
  }

  .viewer-header .mode-switch {
    position: static;
    transform: none;
    background: color-mix(in srgb, currentColor 8%, transparent);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .viewer-header .icon-button, .viewer-header .mode-button {
    color: inherit;
    background: transparent;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .viewer-header .icon-button:disabled { opacity: 0.4; }
  .viewer-header .icon-button:enabled:hover::before,
  .viewer-header .more[aria-expanded="true"]::before,
  .viewer-header .mode-button:hover::before {
    background: color-mix(in srgb, currentColor 9%, transparent);
  }

  .viewer-header .mode-button[aria-selected="true"]::before {
    background: var(--toolbar-surface);
    box-shadow: 0 0 0 2px var(--ring-view-focus-color), 0 1px 5px #0002;
  }

  .viewer-header .mode-button:focus-visible { outline: 2px solid currentColor; }
  .viewer-header ha-svg-icon { --mdc-icon-size: 24px; pointer-events: none; }

  .video-status {
    flex-wrap: wrap;
    position: absolute;
    top: var(--ha-space-2, 8px);
    left: var(--ha-space-2, 8px);
    max-width: calc(100% - 32px);
    z-index: 4;
    display: flex;
    align-items: center;
    gap: 6px;
    pointer-events: none;
  }



  /* HA owns the clickable Live indicator. Short status belongs beside it.
     Long messages and crowded zoom controls get the next clear line. */
  .video-status[data-native] {
    top: var(--badge-next-row, 56px);
  }
  .video-status[data-native]:has(.status-note[data-speaking]):not(:has(.ring-indicator)) {
    left: var(--badge-end, 78px);
    top: var(--badge-center, 22px);
    transform: translateY(-50%);
    max-width: var(--badge-room, calc(100% - 92px));
  }

  .status-note {
    display: inline-flex;
    width: max-content;
    box-sizing: border-box;
    min-width: 0;
    max-width: min(100%, 340px);
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 14px;
    color: #fff;
    background: rgba(0, 0, 0, 0.68);
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
    pointer-events: none;
    text-align: start;
    overflow-wrap: anywhere;
    font-size: 13px;
    font-weight: 500;
    line-height: 18px;
  }

  .status-note svg { flex: none; width: 16px; height: 16px; fill: currentColor; }
  .status-note[data-tone="error"] svg { color: #ff8179; }
  .status-note[data-tone="warning"] svg { color: #ffd273; }
  :host([inline]) .status-note {
    position: absolute;
    top: max(100% + 4px, var(--ring-view-control-size) + 4px);
    left: 0;
    max-width: 228px;
    padding: 4px 8px;
    font-size: 12px;
    line-height: 16px;
  }

  @container viewer-title (width < 52px) {
    :host([inline]) .header-copy:has(.camera-identity) .status-note { top: calc(var(--ring-view-control-size) + 56px); }
  }
  @container ring-view-inline (width >= 380px) {
    :host([inline]) .status-note { max-width: 336px; }
  }
  @container ring-view-inline (height < 180px) {
    :host([inline]) .header-copy:has(.status-note) .camera-identity { display: none; }
    :host([inline]) .header-copy:has(.status-note) .status-note { top: calc(var(--ring-view-control-size) + 2px); }
  }

  /* Match the HA player surface, preserving 48px hit areas and the
     original 40px progress fill inside the hairline border. */
  :host .visitor-action { --action-icon-size: 22px; }
  @media (forced-colors: none) {
    :host .visitor-action {
      background: none;
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
    }
    :host .visitor-action::before {
      inset: 3px;
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 999px;
      -webkit-backdrop-filter: blur(8px);
      backdrop-filter: blur(8px);
    }
    :host .visitor-action:not(.active, .working, .success, .error, .contact-open)::before {
      background: rgba(0, 0, 0, 0.45);
    }
    :host .visitor-action:enabled:hover:not(.active, .working, .success, .error, .contact-open)::before {
      background: rgba(0, 0, 0, 0.58);
    }
  }

  .recording-pip {
    position: absolute;
    z-index: 5;
    bottom: 64px;
    right: max(5px, env(safe-area-inset-right));
  }
  .recording-pip .pip-action { width: 48px; height: 48px; }
  .recording-pip .pip-action svg, :host([inline]) .header-actions .icon-button svg {
    width: 22px;
    height: 22px;
  }
  @media (forced-colors: none) {
    :host([inline]) .header .mode-switch {
      background: rgba(0, 0, 0, 0.45);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    :host([inline]) .header .header-actions .icon-button, .recording-pip .icon-button {
      background: none;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
    :host([inline]) .header-actions .icon-button::after, .recording-pip .icon-button::after {
      content: "";
      position: absolute;
      inset: max(0px, 50% - 21px);
      border: 1px solid rgba(255,255,255,0.15);
      background: rgba(0,0,0,0.45);
      border-radius: 50%;
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      pointer-events: none;
    }
    :host([inline]) .header-actions .icon-button::before, .recording-pip .icon-button::before {
      z-index: 1;
    }
    :host([inline]) .header-actions .icon-button > svg, .recording-pip .icon-button > svg { z-index: 2; }
  }

  .visitor-controls[data-native] {
    bottom: 58px;
    transition: opacity var(--ha-animation-duration-normal, 200ms) ease-in-out;
  }
  .visitor-controls[data-native] .visitor-action-dock, :host([inline]) .visitor-action-dock.icon-only { gap: max(2px, calc(var(--ha-space-2, 8px) - 6px)); }
  @container viewer (width >= 320px) {
    .visitor-controls[data-native]:has(.icon-only) {
      bottom: calc(var(--ha-space-2, 8px) - 3px);
    }
  }
  @container viewer (width >= 540px) {
    .visitor-controls[data-native] { bottom: calc(var(--ha-space-2, 8px) - 3px); }
  }
  /* Keep the middle of short video frames clear for the player's Resume button. */
  :host(:not([inline])) .visitor-controls[data-resume] { bottom: var(--ha-space-2, 8px); }
  .visitor-controls[data-idle]:not(:has(:focus-visible)),
  .status-note[data-idle] { opacity: 0; }
  .visitor-controls[data-idle]:not(:has(:focus-visible)) .visitor-action { pointer-events: none; }
  @media (hover: hover) {
    /* Moving over our sibling buttons makes HA see pointerleave. */
    .media-frame .visitor-controls[data-idle]:hover { opacity: 1; }
    .media-frame .visitor-controls[data-idle]:hover .visitor-action { pointer-events: auto; }
    .media-frame:has(.visitor-controls:hover) .status-note[data-idle] { opacity: 1; }
  }
  .media-frame:has(.visitor-controls :focus-visible) .status-note[data-idle] { opacity: 1; }
  @media (prefers-reduced-motion: reduce) {
    .visitor-controls[data-native] { transition: none; }
  }

  .video-status .ring-indicator { width: 28px; height: 28px; }
  .video-status .ring-indicator svg { width: 18px; height: 18px; }
  .menu-dismiss { position: absolute; inset: 0; z-index: 9; }

  #viewer-menu {
    position: absolute;
    right: var(--toolbar-inset);
    top: calc(100% - 4px);
    width: max-content;
    min-width: min(224px, 84cqw);
    max-width: calc(100% - 2 * var(--toolbar-inset));
    max-height: min(100dvh - var(--viewer-header-height) - 24px, 60dvh);
    overflow: auto;
    overscroll-behavior: contain;
    padding: 4px;
    border-radius: var(--ha-border-radius-md, 12px);
    background: var(--toolbar-surface);
    box-shadow: 0 2px 6px #0003, 0 8px 26px #0002;
    box-sizing: border-box;
  }

  :host([inline]) #viewer-menu {
    min-width: min(230px, calc(100% - 12px));
    --toolbar-surface: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
    color: var(--primary-text-color, #212121);
    top: min(calc(var(--ring-view-control-size) + 14px), max(4px, 100cqh - 112px));
    max-height: calc(100cqh - 8px);
    right: 6px;
    max-width: calc(100% - 12px);
    z-index: 11;
  }
  :host([inline]) #viewer-menu button { color: inherit; }
  :host([inline]) #viewer-menu button:hover { color: inherit; }
  #viewer-menu button {
    display: flex;
    align-items: center;
    text-align: start;
    overflow-wrap: anywhere;
    width: 100%;
    min-height: 48px;
    padding: 10px 14px;
    gap: 14px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font-size: 14px;
    cursor: pointer;
  }

  #viewer-menu button:disabled { opacity: 0.5; cursor: default; }
  #viewer-menu button:enabled:hover, #viewer-menu button:focus-visible {
    background: color-mix(in srgb, currentColor 9%, transparent);
  }
  #viewer-menu button:focus-visible { outline: 2px solid var(--ring-view-focus-color); outline-offset: -2px; }
  #viewer-menu :is(svg, ha-svg-icon) { flex-shrink: 0; }
  #viewer-menu :is(svg, ha-svg-icon) { color: var(--secondary-text-color, #757575); }

  @media (max-width: 600px), (max-height: 500px) and (orientation: landscape) {
    :host(:not([inline])) .dialog {
      --viewer-header-height: calc(64px + env(safe-area-inset-top));
    }
    .viewer-header { padding-top: env(safe-area-inset-top); }
    :host(:not([inline])) .body { height: auto; flex: 1 1 0; }
    :host(:not([inline])) .media-frame { max-height: 100%; }
  }

  @media (max-height: 500px) and (orientation: landscape) {
    :host(:not([inline])) .dialog {
      --viewer-header-height: calc(50px + env(safe-area-inset-top));
    }
  }

  @container viewer (width < 340px) {
    .viewer-header:has(h2) {
      height: calc(var(--viewer-header-height) + 26px);
      padding-bottom: 26px;
    }
    .viewer-heading h2 {
      position: absolute;
      inset: auto 12px 4px;
      text-align: center;
      font-size: 16px;
    }
  }

  @media (forced-colors: active) {
    #viewer-menu { border: 1px solid CanvasText; }
    .viewer-header .mode-button:focus-visible { outline: 3px solid Highlight; }
    .viewer-header .mode-button[aria-selected="true"]::before { background: Highlight; }
  }
`;

export const editorStyles = css`
  :host {
    display: block;
    min-width: 0;
    color: var(--primary-text-color, #212121);
  }

  ha-form {
    display: block;
    min-width: 0;
  }

  .warnings {
    display: grid;
    gap: 8px;
    margin: 0 0 12px;
  }
`;
