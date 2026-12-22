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
    inset: var(--ha-space-2, 8px) var(--ha-space-2, 8px) auto auto;
    box-sizing: border-box;
    border-radius: var(--ha-border-radius-circle, 50%);
    background-color: rgba(0, 0, 0, 0.45);
    width: 42px;
    height: 42px;
    pointer-events: none;
  }

  .picture-return svg, .picture-badge svg {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    fill: currentColor;
  }
`;

// The dashboard identity and transient feedback occupy independent layers.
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

  .camera-identity :is(.name, h2) {
    font-size: var(--ha-font-size-l, 16px);
    line-height: 20px;
    font-weight: 500;
  }

  .media-badge, .status-note, .ring-alert,
  :host([inline]) :where(.blocking-state:not(.playback-error)) .state-title,
  .playback-error .state-title {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: var(--ha-space-1, 4px);
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    min-height: 28px;
    padding-inline: var(--ha-space-2, 8px);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: var(--ha-border-radius-pill, 9999px);
    background-color: rgba(0, 0, 0, 0.45);
    color: var(--ha-color-white, #fff);
    font-size: var(--ha-font-size-s, 12px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1;
    pointer-events: none;
  }

  .media-badge { height: 28px; white-space: nowrap; }

  /* One line stays at native height. Longer feedback can wrap. */
  .status-note, .ring-alert {
    padding-block: 4px;
    line-height: max(16px, 1.3em);
    overflow-wrap: anywhere;
    border-radius: 14px;
  }

  @media (hover: hover) {
    ring-view-activity-time { pointer-events: auto; }
  }

  @media (forced-colors: active) {
    .media-badge { border: 1px solid CanvasText; }
  }
`;

const cameraFaceStyles = css`
  /* HA frontend 20261125.5: ha-camera-player .control, ha-icon-button
     and plain neutral ha-button. Keep a single real button for pointer
     capture, accessible labels and holds. Only the painted face is inset.
     The shipped HA controls compute to backdrop-filter: none. Keep the
     camera image sharp behind the fill and its inner hover layer. */
  .camera-control {
    --camera-inset: 3px;
    --camera-radius: var(--ha-border-radius-pill, 999px);
    --camera-highlight: transparent;
  }
  .icon-button.camera-control { --camera-inset: max(0px, 50% - 21px); }
  .icon-button.camera-control, .icon-only .visitor-action {
    --camera-radius: var(--ha-border-radius-circle, 50%);
  }
  .viewer-header .icon-button svg, .camera-control svg { width: 22px; height: 22px; }
  .camera-control::before {
    content: "";
    position: absolute;
    pointer-events: none;
    z-index: 0;
    inset: var(--camera-inset);
    border-radius: var(--camera-radius);
  }
  @media (forced-colors: none) {
    .camera-control:where(:not(:disabled, .active, .working, .success, .error, .contact-open)) {
      color: var(--ha-color-white, #fff);
    }
    .camera-control::before {
      background-color: rgba(0, 0, 0, 0.45);
      background-image: linear-gradient(var(--camera-highlight), var(--camera-highlight));
    }
    @media (hover: hover) {
      .camera-control:hover:not(:disabled, .active, .working, .success, .error, .contact-open, .holding, :active) {
        --camera-highlight: color-mix(in srgb, currentColor 10%, transparent);
      }
    }
    .camera-control:focus-visible::before {
      box-shadow: none;
      outline: var(--wa-focus-ring, 2px solid var(--primary-color, var(--ring-view-focus-color)));
      outline-offset: -5px;
    }
  }

`;

const previewStyles = css`
  .preview-status {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--ha-card-background, var(--card-background-color, #fff));
    color: var(--secondary-text-color);
    pointer-events: none;
  }

  .preview-status.unavailable {
    background: var(--ha-color-fill-neutral-normal-resting, var(--secondary-background-color, #eee));
  }
`;

export const cardStyles = css`
  ${previewStyles}

  .preview > img.poster {
    position: absolute;
    inset: 0;
  }

  ${cameraFaceStyles}

  ha-card > .history {
    position: absolute;
    top: calc(var(--ha-space-2, 8px) - 1px);
    inset-inline-end: calc(var(--ha-space-2, 8px) - 1px);
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    padding: 0;
    color: white;
    background: transparent;
    cursor: pointer;
  }
  ha-card > .history svg { position: relative; fill: currentColor; }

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

  ha-card.safe-preview:has(+ .preview-tools) { height: auto; }
  .preview-tools {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    padding-block-start: var(--ha-space-3, 12px);
    gap: var(--ha-space-2, 8px);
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
    container-type: inline-size;
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    min-height: 120px;
    aspect-ratio: var(--ring-view-aspect-ratio, 16 / 9);
    overflow: hidden;
    outline: none;
  }

  :host([layout="grid"]):not([intrinsic-grid-height]) .preview {
    aspect-ratio: auto;
  }

  :host([layout="grid"][intrinsic-grid-height]) .preview {
    height: auto;
  }

  /* Reserve the toolbar outside the picture's aspect ratio. A fixed grid
     instead includes it in the height allocated by Home Assistant. */
  [data-toolbar] {
    --viewer-header-height: 64px;
    /* Let ha-card paint the rounded corners once. Black behind a clipped
       toolbar shows through the antialiased edge, including in the editor. */
    background: transparent;
    box-sizing: content-box;
    padding-block: var(--toolbar-before, var(--viewer-header-height)) var(--toolbar-after, 0px);
    height: auto;
  }
  [data-toolbar="bottom"] {
    --toolbar-before: 0px;
    --toolbar-after: var(--viewer-header-height);
  }
  :host([layout="grid"]:not([intrinsic-grid-height])) [data-toolbar] {
    box-sizing: border-box;
    aspect-ratio: auto;
    height: 100%;
  }
  [data-toolbar] > ring-view-dialog {
    position: absolute;
    inset: 0;
  }
  .preview[data-toolbar] > :is(img, .placeholder) {
    position: absolute;
    inset: var(--toolbar-before, var(--viewer-header-height)) 0 var(--toolbar-after, 0px);
    height: calc(100% - var(--viewer-header-height));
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
    inset: calc(var(--ha-space-2, 8px) + 3px) auto auto calc(var(--ha-space-2, 8px) + clamp(0px, 50cqw - 164px, 4px));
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
    inset: 50% auto auto 50%;
    transform: translate(-50%, -50%);
    width: max-content;
    max-width: calc(100% - 16px);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }

  .ring-alert svg {
    width: 16px;
    height: 16px;
    flex: none;
    fill: currentColor;
  }

  @media (prefers-reduced-motion: reduce) {
    .preview:active::after {
      display: none;
    }
  }
`;

export const dialogStyles = css`
  ${previewStyles}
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
    background: rgba(255, 255, 255, 0.8);
  }

  .media-badge[data-status="live"]::before { background: var(--ha-color-green-60, #00ac49); }
  .media-badge[data-status="disconnected"]::before { background: var(--ha-color-red-60, #ff6259); }

  @media (prefers-reduced-motion: no-preference) {
    .media-badge:is([data-status="connecting"], [data-status="reconnecting"], [data-status="loading"])::before {
      animation: badge-pulse 1.2s ease-in-out infinite;
    }
  }

  @keyframes badge-pulse {
    50% { opacity: 0.3; }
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

  .camera-title {
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
  }
  /* A ring is a transient status. Keep it outside the normal layout so
     neither the timestamp nor any interactive target moves on a Ding. */
  .ring-indicator {
    position: absolute;
    display: grid;
    place-items: center;
    box-sizing: border-box;
    width: 42px;
    height: 42px;
    border-radius: 50%;
    color: #ffbd54;
    background: rgba(0, 0, 0, .45);
    background-clip: padding-box;
    border: 1px solid rgba(255, 255, 255, .15);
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

  .viewer-header .icon-button::before,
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

  @media (hover: hover) {
    .mode-button:hover:where(:enabled:not([aria-selected="true"]))::before {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
  }

  .viewer-header .icon-button:active::before,
  .mode-button:active::before {
    background: var(--ha-color-fill-neutral-normal-active, rgba(255, 255, 255, 0.18));
  }

  .icon-button:disabled {
    color: rgba(255, 255, 255, 0.38);
    cursor: default;
  }

  .snapshot-action[aria-busy="true"] svg {
    animation: spin 0.85s linear infinite;
  }

  .icon-button:focus-visible,
  .mode-button:focus-visible,
  .action-button:focus-visible {
    outline: none;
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

  /* The switch's layout box holds two full touch targets. Paint the
     84 × 42 px pill inside that box in every header, including previews. */
  .mode-switch {
    position: relative;
    grid-column: 2;
    grid-row: 1;
    display: flex;
    align-items: center;
    justify-self: center;
    min-height: var(--ring-view-control-size);
    gap: 0;
    overflow: visible;
    border-radius: 28px;
    pointer-events: auto;
  }

  .mode-switch::before {
    content: "";
    position: absolute;
    box-sizing: border-box;
    inset: var(--face-inset) calc(2 * var(--face-inset));
    border-radius: inherit;
    background: var(--switch-surface, rgba(0, 0, 0, 0.45));
    pointer-events: none;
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

  /* Each 42 px half has a 3 px margin around the 36 px face. Offset
     the icon by the same amount as its face when the hit target grows. */
  .mode-button::before {
    inset: calc(3px + var(--face-inset));
  }
  .mode-button.recording::before {
    inset-inline: calc(3px + 2 * var(--face-inset)) 3px;
  }
  .mode-button.live::before {
    inset-inline: 3px calc(3px + 2 * var(--face-inset));
  }
  .mode-button.recording > svg {
    inset-inline-start: var(--face-inset);
  }
  .mode-button.live > .mode-icon-live {
    inset-inline-end: var(--face-inset);
  }

  /* Selection changes the fill. Only keyboard focus draws a ring. */
  .mode-button[aria-selected="true"]::before {
    background: var(--switch-selected-surface, rgba(255, 255, 255, 0.17));
    box-shadow: var(--switch-selected-shadow, none);
  }

  .icon-button:focus-visible::before,
  .mode-button:focus-visible::before {
    box-shadow: 0 0 0 3px var(--ring-view-focus-color);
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
  .archive-hls,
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

  /* Keep the native timeline and volume controls clickable. */
  .expand-surface[data-transport] {
    bottom: 64px;
    height: calc(100% - 64px);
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
    gap: max(2px, calc(var(--ha-space-2, 8px) - 6px));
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
    gap: var(--action-gap);
    padding: 0 16px;
    overflow: hidden;
    border: 0;
    border-radius: 999px;
    color: #fff;
    background: transparent;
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

  .visitor-action:focus-visible {
    z-index: 2;
    outline: none;
  }

  .visitor-action:disabled {
    color: rgba(255, 255, 255, 0.4);
    cursor: default;
  }

  .visitor-action svg {
    flex: 0 0 auto;
  }

  .talk-action.active {
    color: var(--ring-view-action-text);
  }

  .visitor-action.talk-action.active::before,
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
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-2, 8px);
    min-height: var(--ring-view-control-size);
    padding: 0 16px;
    border: 0;
    border-radius: var(--ha-border-radius-pill, 9999px);
    color: #fff;
    background: transparent;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    position: relative;
    isolation: isolate;
  }
  .action-button.camera-control::before { z-index: -1; }
  .action-button svg { flex: none; width: 22px; height: 22px; }
  .action-button:active::before { background-color: #0009; }

  .play-layer {
    background: rgba(0, 0, 0, 0.18);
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

    .body {
      width: 100%;
      height: 100%;
    }

    /* Only the camera viewer needs centering. The Recordings dialog
       already sizes its slotted player with flexbox. */
    .body > .media-frame {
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

    .body > .media-frame {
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
    .snapshot-action[aria-busy="true"] svg {
      animation: none;
    }

    .door-action.holding::after {
      width: auto;
      animation: none;
      clip-path: inset(0);
    }
  }

  @media (forced-colors: active) {
    .mode-switch {
      forced-color-adjust: none;
      color: ButtonText;
    }
    .mode-switch::before,
    .ring-indicator,
    .camera-control,
    .chrome-action,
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
    .action-button:focus-visible,
    .visitor-action:focus-visible {
      outline: 3px solid Highlight;
      outline-offset: -4px;
      forced-color-adjust: none;
    }

    .mode-switch .mode-button[aria-selected="true"] {
      color: HighlightText;
      --switch-selected-shadow: none;
    }

    .visitor-action.talk-action.active,
    .visitor-action.door-action.working {
      color: HighlightText;
    }

    .mode-button[aria-selected="true"]::before,
    .visitor-action.talk-action.active::before,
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
    background: transparent;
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
    background: transparent;
    width: 100%;
    height: 100%;
    container-name: ring-view-inline;
    container-type: size;
  }

  /* Let the HA card paint through the rounded corners while loading.
     Stacked black surfaces leave a fine dark line at fractional heights. */
  .media-frame:has(> .preview-status) {
    background: transparent;
  }

  :host([inline]) .media-frame {
    top: auto;
    width: 100%;
    height: 100%;
    min-height: 120px;
    max-height: none;
    transform: none;
  }

  /* Use the same 42px circles, 22px icons and visible spacing in both
     toolbars. The touch targets can grow without moving the icons. */
  :host([inline]) .header, .viewer-header {
    --face-inset: max(0px, (var(--ring-view-control-size) - 42px) / 2);
    --target-inset: max(0px, var(--ha-space-2, 8px) - var(--face-inset));
    --camera-gap: max(2px, calc(var(--ha-space-2, 8px) + 42px - var(--ring-view-control-size)));
  }

  :host([inline]) .header {
    --ring-view-header-actions-width: var(--ring-view-control-size);
    display: grid;
    grid-template-columns:
      minmax(0, 1fr) auto
      minmax(var(--ring-view-header-actions-width), 1fr);
    min-height: 64px;
    gap: var(--ha-space-2, 8px);
    padding: var(--target-inset) var(--target-inset) 14px;
    background: transparent;
  }

  /* Crossfade the two vertical fades without darkening their overlap.
     The longer fade protects the name and age on bright recordings. */
  :host([inline]) .header::before,
  :host([inline]) .header::after {
    content: "";
    position: absolute;
    inset: 0 0 auto;
    z-index: -1;
    pointer-events: none;
    height: 67px;
    background: linear-gradient(rgb(0 0 0 / 55%), transparent);
  }
  :host([inline]) .header::before {
    mask-image: linear-gradient(to right, transparent 90px, black 164px);
  }
  :host([inline]) .header::after {
    height: 82px;
    background: linear-gradient(#000c, transparent);
    mask-image: linear-gradient(to right, black 90px, transparent 164px);
    mix-blend-mode: plus-lighter;
  }

  :host([inline]) button {
    scroll-margin-block-start: calc(var(--header-height, 0px) + var(--safe-area-inset-top, 0px));
  }

  :host([inline]) .header.without-controls {
    grid-template-columns: minmax(0, 1fr) 0 auto;
  }

  :host([inline]) .header.camera-actions-one {
    --ring-view-header-actions-width: calc(
      2 * var(--ring-view-control-size) + var(--camera-gap)
    );
  }

  :host([inline]) .header.camera-actions-two {
    --ring-view-header-actions-width: calc(
      3 * var(--ring-view-control-size) + 2 * var(--camera-gap)
    );
  }

  :host([inline]) .header.camera-actions-three {
    --ring-view-header-actions-width: calc(4 * var(--ring-view-control-size) + 3 * var(--camera-gap));
  }
  :host([inline]) .header-copy {
    position: relative;
    inset: auto;
    /* Center the original 20 + 16 px text block on the 42 px face.
       Reserve the subtitle height even in Live to keep the name fixed. */
    margin-block-start: calc(var(--face-inset) + 3px);
    margin-inline-start: calc(var(--face-inset) + clamp(0px, 50cqw - 164px, 4px));
  }

  /* Center the icon and the painted face on the same hit target, even
     when the target changes from 44 to 48 px or PiP moves down a row. */
  :host([inline]) .header .icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    line-height: 0;
  }
  :host([inline]) .header .icon-button > svg {
    display: block;
    flex: none;
    margin: 0;
  }

  :host([inline]) .header .header-actions {
    position: relative;
    inset: auto;
    display: flex;
    width: auto;
    min-height: var(--ring-view-control-size);
    flex-direction: row;
    gap: var(--camera-gap);
    background: transparent;
    transform: none;
  }

  :host([inline]) .camera-actions {
    display: flex;
    gap: var(--camera-gap);
  }

  :host([inline]) .visitor-controls {
    right: 8px;
    bottom: calc(var(--ha-space-2, 8px) - 3px);
    left: 8px;
  }

  /* Match the native viewer's raised row. On shorter cards keep the
     targets below a centered 28px status and above the audio controls. */
  @container ring-view-inline (320px <= width < 540px) and (height >= 220px) {
    :host([inline]) .visitor-controls:has(.visitor-action-dock:not(.icon-only, .door-only, .talk-only)) {
      bottom: clamp(48px, 50cqh - 66px, 58px);
    }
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

  :host .header.has-pip .header-copy {
    position: relative;
    inset: auto;
  }

  /* A fixed centre track keeps the switch in place through loading, errors,
     snapshots becoming available and changes between Live and recordings. */
  :host([inline]) .header:has(.mode-switch) {
    grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
  }
  :host([inline]) .header .camera-actions { position: relative; }
  @container ring-view-inline (width < 340px) {
    :host([inline]) .header { --ring-view-control-size: 44px; }
  }
  @container ring-view-inline (width < 320px) {
    :host([inline]) .header:has(.mode-switch) {
      --ring-view-control-size: min(44px, calc((100cqw - 20px) / 6));
      --camera-gap: 2px;
      --target-inset: 4px;
      gap: 4px;
    }
  }

  /* Keep History and Expand anchored. A fourth action wraps first,
     then a third. Absolute positioning keeps the title on the top row. */
  @container ring-view-inline (width < 520px) {
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .pip-action {
      position: absolute;
      inset: calc(100% + var(--camera-gap)) auto auto calc(100% + var(--camera-gap));
    }
  }
  @container ring-view-inline (width < 430px) {
    :host([inline]) .header.camera-actions-two:has(.mode-switch) .camera-actions > :last-child {
      position: absolute;
      inset: calc(100% + var(--camera-gap)) auto auto calc(100% + var(--camera-gap));
    }
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .snapshot-camera {
      position: absolute;
      inset: calc(100% + var(--camera-gap)) auto auto 0;
    }
  }
  @container viewer-title (width < 52px) {
    .header-copy .camera-identity {
      position: absolute;
      inset: calc(var(--ring-view-control-size) + 4px) auto auto 0;
      width: max-content;
      max-width: 144px;
    }
  }

  /* Use the free slot below Expand, next to stacked PiP, or before the
     camera controls on wider cards. The face centers are 50px apart. */
  :host([inline]) .header .ring-indicator {
    top: calc(50% + 29px);
    right: var(--face-inset);
  }
  @container ring-view-inline (320px <= width < 430px) and (height >= 190px) {
    :host([inline]) .header.camera-actions-two .ring-indicator {
      right: calc(50px + var(--face-inset));
    }
  }
  @container ring-view-inline (width >= 340px) {
    :host([inline]) .header:not(.camera-actions-one, .camera-actions-two, .camera-actions-three) .ring-indicator {
      top: calc(50% - 21px);
      right: calc(50px + var(--face-inset));
    }
  }
  @container ring-view-inline (width >= 440px) {
    :host([inline]) .header.camera-actions-one .ring-indicator {
      top: calc(50% - 21px);
      right: calc(100px + var(--face-inset));
    }
  }
  @container ring-view-inline (width >= 540px) {
    :host([inline]) .header.camera-actions-two .ring-indicator {
      top: calc(50% - 21px);
      right: calc(150px + var(--face-inset));
    }
  }

  /* Match painted bounds, not only the 24px SVG view boxes. The camera
     path spans y=2..20. Its centre sits one unit above the other glyphs. */
  .snapshot-camera svg {
    transform: translateY(1px);
  }

  .viewer-header .icon-button::before { inset: var(--face-inset); }

  @media (forced-colors: active) {
    :host .header.has-pip .pip-action[aria-pressed="true"] {
      background: Highlight;
      color: HighlightText;
    }
  }

  @container ring-view-inline (width < 520px) {
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .ring-indicator {
      right: calc(50px + var(--face-inset));
    }
  }
  @container ring-view-inline (width < 430px) {
    :host([inline]) .header.camera-actions-three:has(.mode-switch) .ring-indicator {
      right: calc(100% + var(--camera-gap) + var(--face-inset));
    }
  }
  @container ring-view-inline (width < 320px) or (height < 190px) {
    :host([inline]) .header.camera-actions-two:has(.mode-switch) .ring-indicator {
      right: calc(100% + var(--camera-gap) + var(--face-inset));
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

  @container ring-view-inline (max-height: 220px) {
    :host([inline]) .blocking-state:not(.playback-error) {
      place-items: center;
      padding: 54px 8px 0;
    }

    :host([inline]) .blocking-state .state-card {
      gap: 6px;
    }

    :host([inline]) .blocking-state:not(.playback-error) .action-button {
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

  :host(:not([inline])) ring-view-history > .media-frame {
    flex: 1;
    max-height: none;
    aspect-ratio: auto;
    --ring-view-fit-mode: contain;
  }
  /* Keep the native dialog surface behind the spinner and failed clips.
     The player controls need a darker tint over a light dialog than video. */
  ring-view-history > .media-frame > .playback-error,
  .clip-status {
    background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
  }
  @media (forced-colors: none) {
    ring-view-history .playback-error .state-title,
    ring-view-history .playback-error .camera-control::before {
      background-color: rgba(0, 0, 0, 0.65);
    }
  }
  .clip-status {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--ha-space-3, 12px);
    color: var(--primary-text-color);
  }
  @media (min-width: 601px) and (min-height: 501px) {
    :host(:not([inline])) .history-dialog {
      box-sizing: border-box;
      width: min(95vw, var(--ha-dialog-width-md, 580px));
      background: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
      color: var(--primary-text-color);
      border-color: var(--divider-color);
    }
    :host(:not([inline])) .history-dialog:has(ring-view-history[playing]) {
      width: min(95vw, var(--ha-dialog-width-lg, 1024px));
    }
  }

  .viewer-header {
    --ring-view-focus-color: var(--primary-color, #039be5);
    --toolbar-surface: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
    --toolbar-inset: max(var(--target-inset), env(safe-area-inset-left), env(safe-area-inset-right));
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

  .viewer-actions {
    grid-column: 3;
    justify-content: flex-end;
    gap: var(--camera-gap);
  }

  :host([inline]) .dashboard-toolbar {
    background: transparent;
    display: flex;
    flex-direction: column;
    height: 100%;
    container: dashboard / inline-size;
  }
  :host([inline]) .dashboard-toolbar .body { height: auto; }
  .dashboard-toolbar .viewer-header {
    background: transparent;
    --toolbar-surface: var(--ha-card-background, var(--card-background-color, #fff));
    --toolbar-inset: var(--target-inset);
    grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
  }
  .viewer-header:not([data-doorbell]):not(:has(.mode-switch)) {
    grid-template-columns: minmax(0, 1fr) 0 max-content;
  }
  /* Use the card edge as the reference, independent of the hit target inset. */
  .dashboard-toolbar .viewer-heading {
    padding-inline-start: max(0px, var(--ha-space-3, 12px) - var(--toolbar-inset));
  }

  /* Mirror HA's dialog navigation inset, 48px button and title gap.
     Adjust only the heading so both tracks stay the same width. */
  :host(:not([inline])) .viewer-heading {
    --navigation-inset: var(--ha-space-1, 4px);
    margin-inline-start: calc(max(var(--navigation-inset), env(safe-area-inset-left), env(safe-area-inset-right)) - var(--toolbar-inset));
    gap: var(--ha-space-1, 4px);
  }
  @media (min-width: 450px) and (min-height: 500px) {
    :host(:not([inline])) .viewer-heading { --navigation-inset: var(--ha-space-2, 8px); }
  }
  .viewer-heading .close {
    flex: none;
    width: var(--ha-space-12, 48px);
    height: var(--ha-space-12, 48px);
    --ha-icon-button-size: var(--ha-space-12, 48px);
    --face-inset: 3px;
  }
  .viewer-heading :is(ring-view-activity-time, .toolbar-status) {
    display: block;
    font-size: var(--ha-font-size-s, 12px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 16px;
    color: var(--secondary-text-color, #757575);
    text-shadow: none;
  }
  .toolbar-status {
    padding: 0;
    border: 0;
    background: none;
    text-align: inherit;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
    pointer-events: none;
  }
  button.toolbar-status {
    cursor: pointer;
    pointer-events: auto;
  }
  button.toolbar-status:hover { text-decoration: underline; }
  .toolbar-status:is([data-status="live"], [data-status="disconnected"])::before {
    content: "";
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-inline-end: 4px;
    background: var(--ha-color-green-60, #00ac49);
  }
  .toolbar-status[data-status="disconnected"]::before { background: var(--ha-color-red-60, #ff6259); }
  .viewer-heading .ring-indicator {
    position: static;
    flex: none;
  }
  /* Compact the gaps around the two remaining actions on the smallest cards. */
  @container dashboard (width < 340px) {
    .dashboard-toolbar .viewer-header {
      --ring-view-control-size: 44px;
      gap: 4px;
    }
    .dashboard-toolbar .viewer-heading { gap: 0; }
    .dashboard-toolbar .viewer-heading .ring-indicator { width: 28px; height: 28px; }
  }
  @container dashboard (width < 320px) {
    .dashboard-toolbar .viewer-header {
      --ring-view-control-size: min(44px, calc((100cqw - 20px) / 6));
      --toolbar-inset: 4px;
      --camera-gap: 2px;
      gap: 4px;
    }
  }

  .viewer-header .ring-indicator {
    background: #45494d;
    background: color-mix(in srgb, var(--toolbar-surface) 24%, #090e13);
  }

  .viewer-heading h2 {
    /* HA more-info .title .main inside ha-dialog-header. */
    color: var(--primary-text-color, inherit);
    font-size: var(--ha-font-size-xl, 20px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: var(--ha-line-height-condensed, 1.2);
    text-shadow: none;
  }

  .viewer-header .mode-switch {
    --switch-surface: color-mix(in srgb, currentColor 8%, transparent);
    --switch-selected-surface: color-mix(in srgb, var(--toolbar-surface) 75%, white);
    --switch-selected-shadow: 0 1px 5px #0002;
  }

  .viewer-header .icon-button, .viewer-header .mode-button {
    color: inherit;
    background: transparent;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .viewer-header .icon-button:disabled { opacity: 0.4; }
  @media (hover: hover) {
    /* Preview icons are non-interactive spans. Exclude disabled player
       buttons while keeping the same hover surface in the editor. */
    .viewer-header .icon-button:not(:disabled):hover::before {
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
  }
  .viewer-header :is(.more, .overflow)[aria-expanded="true"]::before {
    background: color-mix(in srgb, currentColor 9%, transparent);
  }

  .viewer-header ha-svg-icon { --mdc-icon-size: 24px; pointer-events: none; }

  .video-status {
    flex-wrap: wrap;
    position: absolute;
    top: var(--ha-space-2, 8px);
    left: var(--ha-space-2, 8px);
    max-width: calc(100% - 32px);
    z-index: 4;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    pointer-events: none;
  }

  /* Keep transient feedback clear of HA's zoom and minimap controls. */
  .video-status[data-native] {
    top: var(--controls-next-row, 56px);
  }
  .video-status[data-native]:has(.status-note[data-speaking]) {
    top: var(--controls-center, 22px);
    transform: translateY(-50%);
    max-width: var(--controls-room, calc(100% - 16px));
  }

  .status-note {
    width: max-content;
    max-width: min(100%, 340px);
    text-align: start;
  }

  @media (forced-colors: none) {
    .status-note:is([data-tone="error"], [data-tone="warning"]) {
      background-color: rgba(0, 0, 0, 0.68);
    }
  }

  .status-note svg { flex: none; width: 16px; height: 16px; fill: currentColor; }
  .status-note[data-tone="error"] svg { color: #ff8179; }
  .status-note[data-tone="warning"] svg { color: #ffd273; }
  /* Match ha-camera-stream-badge. Only the dashboard moves its status
     to the center. Never intercept gestures intended for the video. */
  .dashboard-status {
    position: absolute;
    inset: 0;
    z-index: 4;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    place-items: center;
    padding-inline: var(--ha-space-2, 8px);
    pointer-events: none;
  }

  .dashboard-status > :is(.media-badge, .status-note),
  :host([inline]) :where(.blocking-state:not(.playback-error)) .state-title,
  .playback-error .state-title {
    justify-self: center;
    text-align: center;
    background-color: rgba(0, 0, 0, 0.45);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    font-size: var(--ha-font-size-s, 12px);
    line-height: 1;
    border-radius: var(--ha-border-radius-pill, 9999px);
  }

  .playback-error .state-title {
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .dashboard-status .status-note::before,
  :host([inline]) :where(.blocking-state:not(.playback-error)) .state-title::before,
  .playback-error .state-title::before {
    content: "";
    width: 8px;
    height: 8px;
    flex: none;
    border-radius: var(--ha-border-radius-circle, 50%);
    background-color: rgba(255, 255, 255, 0.8);
  }
  .dashboard-status [data-tone="error"]::before,
  .playback-error .state-title::before {
    background-color: var(--ha-color-red-60, #ff6259);
  }
  .dashboard-status [data-tone="warning"]::before {
    background-color: rgba(255, 255, 255, 0.5);
  }

  @media (prefers-reduced-motion: no-preference) {
    .dashboard-status [data-status="live"] {
      animation: inline-live-fade 250ms 1200ms ease-out forwards;
    }
  }
  @keyframes inline-live-fade { to { opacity: 0; } }

  /* Keep the retry action below the badge. Short cards need the whole
     remaining space below the toolbar for both elements. */
  @container ring-view-inline (height >= 180px) {
    :host([inline]) .blocking-state:not(.playback-error) {
      padding: 0 12px;
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: calc(50% - 14px) auto;
      align-items: start;
    }
    :host([inline]) .blocking-state:not(.playback-error) .state-card {
      grid-row: 2;
      gap: 8px;
    }
  }
  @container ring-view-inline (height < 140px) {
    :host([inline]) .body:has(.dashboard-status) .visitor-controls {
      visibility: hidden;
      pointer-events: none;
    }
    :host([inline]) .blocking-state .state-card {
      flex-direction: row;
      justify-content: center;
    }
  }
  @container ring-view-inline (height < 280px) {
    :host([inline]) .blocking-state .state-detail { display: none; }
  }

  /* Retry must never sit under a door control. Reserve the actual rows
     that share the picture. A toolbar outside it needs no extra space. */
  .body:has(.playback-error) .visitor-controls {
    bottom: var(--ha-space-2, 8px);
  }
  .body:has(.visitor-controls) .playback-error {
    --error-footer: calc(var(--ring-view-primary-size) + 2 * var(--ha-space-2, 8px));
  }
  .body:has(> .header) .playback-error {
    --error-header: calc(var(--ring-view-control-size) + var(--ha-space-2, 8px));
  }
  .body .playback-error {
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    padding: var(--error-header, 0px) var(--ha-space-2, 8px) var(--error-footer, 0px);
  }
  .body .playback-error .state-card {
    max-height: 100%;
    overflow: auto;
  }
  @container ring-view-inline (height < 210px) {
    .body:has(.visitor-controls) .playback-error .state-card {
      flex-direction: row;
      justify-content: center;
    }
  }
  /* A very short overlay only fits one row below the header. Reserve
     the end of that row for the existing icon-only door control. */
  @container ring-view-inline (height < 176px) {
    .body:has(> .header):has(.visitor-controls) .playback-error.blocking-state {
      padding-bottom: 0;
      padding-inline-end: var(--error-footer);
    }
    .body:has(> .header):has(.playback-error) .visitor-controls {
      inset-inline-start: auto;
    }
    .body:has(> .header):has(.playback-error) .visitor-action {
      width: var(--ring-view-primary-size);
      padding-inline: var(--ha-space-2, 8px);
    }
    .body:has(> .header):has(.playback-error) .visitor-action > span { display: none; }
  }

  ${cameraFaceStyles}

  .visitor-controls[data-native] {
    bottom: 58px;
    transition: opacity var(--ha-animation-duration-normal, 200ms) ease-in-out;
  }
  @container viewer (width >= 320px) {
    .visitor-controls[data-native]:has(.icon-only) {
      bottom: calc(var(--ha-space-2, 8px) - 3px);
    }
  }
  /* A single Talk button fits between HA's audio and PiP/fullscreen
     groups on phones. Reserve two 40px controls and the player gaps
     on each side so large text cannot cover the native hit targets. */
  @container viewer (width >= 360px) {
    .visitor-controls[data-native]:has(.talk-only) {
      bottom: calc(var(--ha-space-2, 8px) - 3px);
      inset-inline: calc(80px + 3 * var(--ha-space-2, 8px));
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

  .action-button.camera-control { --camera-inset: max(0px, 50% - 21px) 0; }

  .snapshot-preview, .snapshot-hint {
    margin: 0 10px;
    padding: 9px 0;
    font-size: 13px;
    color: var(--secondary-text-color, #757575);
    line-height: 18px;
  }
  .snapshot-preview {
    display: flex;
    align-items: center;
    gap: 10px;
    border-bottom: 1px solid var(--divider-color, #8884);
    font-weight: 500;
  }
  .snapshot-preview img, .snapshot-preview canvas {
    width: 36px;
    height: 26px;
    flex: none;
    border-radius: 5px;
    object-fit: cover;
  }
  .snapshot-hint {
    max-width: 240px;
    overflow-wrap: anywhere;
    border-top: 1px solid var(--divider-color, #8884);
  }

  .menu-dismiss { position: absolute; inset: 0; z-index: 9; }

  #viewer-menu {
    position: absolute;
    right: var(--menu-right, var(--toolbar-inset));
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
    --menu-right: 6px;
    --menu-top: 4px;
    min-width: min(230px, 100% - var(--menu-right) - 6px);
    --toolbar-surface: var(--ha-dialog-surface-background, var(--card-background-color, #fff));
    color: var(--primary-text-color, #212121);
    top: var(--menu-top);
    max-height: calc(100% - var(--menu-top) - 4px);
    right: var(--menu-right);
    max-width: calc(100% - var(--menu-right) - 6px);
    z-index: 11;
  }
  :host([inline]) #viewer-menu[data-beside],
  :host([inline]) [data-bottom-toolbar] #viewer-menu {
    max-height: calc(100% - 8px);
    top: auto;
    bottom: 4px;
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
    :host(:not([inline])) .viewer-header { padding-top: env(safe-area-inset-top); }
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
      height: calc(var(--viewer-header-height) + 44px);
      padding-bottom: 44px;
    }
    .viewer-heading .camera-title {
      position: absolute;
      inset: auto 12px 4px;
      width: auto;
      text-align: center;
    }
    .viewer-heading h2 { font-size: 17px; }
    .viewer-heading button.toolbar-status { margin-inline: auto; }
  }

  /* Reserve the second row even between rings. Never cover HA's zoom
     overview or reset control, including on phones in landscape. */
  @container viewer (width < 454px) {
    .viewer-header[data-doorbell]:has(h2) {
      height: calc(var(--viewer-header-height) + 48px);
      padding-bottom: 48px;
    }
    .viewer-header[data-doorbell] .viewer-heading .camera-title {
      position: absolute;
      inset: auto 60px 4px;
      width: auto;
      text-align: center;
    }
    .viewer-header[data-doorbell] button.toolbar-status { margin-inline: auto; }
    .viewer-header[data-doorbell] .ring-indicator {
      position: absolute;
      right: calc(var(--toolbar-inset) + var(--face-inset));
      bottom: 4px;
    }
  }

  @media (forced-colors: active) {
    #viewer-menu { border: 1px solid CanvasText; }
  }
`;
