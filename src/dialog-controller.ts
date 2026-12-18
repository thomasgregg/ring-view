import type { CameraMode, NormalizedConfig } from "./types";
import { floatingLiveFor } from "./media/inline-live";
import { dashboardPictureFor } from "./media/dashboard-picture";
import {
  currentUrl,
  removeRingViewUrl,
  replaceCurrentUrl,
  viewerIdentity,
} from "./utilities/dialog-url";

export const RING_VIEW_DIALOG_TAG = "ring-view-dialog";
export const RING_ALERT_DURATION_MS = 12_000;

export interface RingViewDialogParams {
  config: NormalizedConfig;
  mode: CameraMode;
  opener?: HTMLElement;
  ringingUntil?: number;
  returnUrl?: string;
  restored?: boolean;
  openHistory?: boolean;
  archiveClip?: import("./media/history").Recording;
  cardId?: string;
  resumePicture?: boolean;
  notificationCamera?: string;
}

interface PictureOwner {
  returnPicture(): void | "live";
}

interface ActiveRingViewDialog extends PictureOwner {
  minimizedFor(config: NormalizedConfig): boolean;
  isOpenFor(params: RingViewDialogParams): boolean;
  adoptRestoredDialog(params: RingViewDialogParams): void;
  checkRestoreAccess(): void;
}

let activeRingViewDialog: ActiveRingViewDialog | undefined;

// Notification links predate scoped restores. Account for cards that mount
// later, including cards in a different shadow root on the same dashboard.
const mounted = new Map<HTMLElement, NormalizedConfig>();
export function trackViewerCard(card: HTMLElement, config?: NormalizedConfig): void {
  if (config) mounted.set(card, config);
  else mounted.delete(card);
  activeRingViewDialog?.checkRestoreAccess();
}

export function matchesCamera(config: NormalizedConfig, camera: string): boolean {
  // Older cards have no primary. Either explicitly paired source can identify them.
  return config.entity ? config.entity === camera
    : config.live_entity === camera || config.recording_entity === camera;
}

export function notificationCards(camera: string): NormalizedConfig[] {
  return Array.from(mounted.values()).filter(config => matchesCamera(config, camera));
}

export function conflictingViewer(config: NormalizedConfig): boolean {
  for (const other of mounted.values()) {
    if (config.live_entity === other.live_entity && config.recording_entity === other.recording_entity
      && viewerIdentity(config) !== viewerIdentity(other)) return true;
  }
  return false;
}

export function registerActiveRingViewDialog(dialog: ActiveRingViewDialog): void {
  activeRingViewDialog = dialog;
}

export function unregisterActiveRingViewDialog(dialog: ActiveRingViewDialog): void {
  if (activeRingViewDialog === dialog) activeRingViewDialog = undefined;
}

export function minimizedViewer(config: NormalizedConfig): PictureOwner | undefined {
  return activeRingViewDialog?.minimizedFor(config) ? activeRingViewDialog : floatingLiveFor(config) ?? dashboardPictureFor(config);
}

function adoptActiveRingViewDialog(params: RingViewDialogParams): boolean {
  if (!params.restored || !activeRingViewDialog?.isOpenFor(params)) return false;
  activeRingViewDialog.adoptRestoredDialog(params);
  return true;
}

interface ShowDialogDetail {
  dialogTag: typeof RING_VIEW_DIALOG_TAG;
  dialogImport: () => Promise<unknown>;
  dialogParams: RingViewDialogParams;
  addHistory: true;
}

/**
 * Ask Home Assistant's application-level dialog manager to own the viewer.
 * Keeping the viewer outside the card lets responsive dashboard layouts move
 * or recreate the card without interrupting an active camera session.
 */
export function showRingViewDialog(
  source: HTMLElement,
  params: RingViewDialogParams,
): void {
  // A sections layout can recreate the originating card while Home Assistant's
  // application-owned dialog remains connected. The replacement card sees the
  // recoverable URL too, but must adopt that dialog rather than show it again.
  // This module state intentionally resets on a genuine frontend reload.
  if (adoptActiveRingViewDialog(params)) return;

  // Home Assistant's native More info flow keeps the underlying history entry
  // clean, then puts recoverable dialog state on the dialog entry itself.
  const returnUrl = removeRingViewUrl(currentUrl());
  replaceCurrentUrl(returnUrl);
  source.dispatchEvent(
    new CustomEvent<ShowDialogDetail>("show-dialog", {
      detail: {
        dialogTag: RING_VIEW_DIALOG_TAG,
        dialogImport: () => import("./ring-view-dialog"),
        dialogParams: { ...params, returnUrl },
        addHistory: true,
      },
      bubbles: true,
      composed: true,
    }),
  );
}
