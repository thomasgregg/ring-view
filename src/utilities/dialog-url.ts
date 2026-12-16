import type { CameraMode, NormalizedConfig } from "../types";

const CAMERA_PARAM = "ring-view-camera";
const LIVE_ENTITY_PARAM = "ring-view-live-entity";
const RECORDING_ENTITY_PARAM = "ring-view-recording-entity";
const CARD_PARAM = "ring-view-card";
const SESSION_KEY = "ring-view:viewer";

// Never put door identifiers in a recovery URL. Keep just the current
// viewer's binding in this tab, and never reconstruct a lock from storage.
export function viewerIdentity(config: NormalizedConfig): string {
  return JSON.stringify([config.entity, config.live_entity, config.recording_entity,
    config.snapshot_entity, config.doorbell_entity, config.door_entity,
    config.door_contact_entity, config.door_action, config.door_hold_to_activate,
    config.door_control_location, config.door_control_visibility, config.name]);
}

export function rememberViewer(config: NormalizedConfig): string {
  try {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
    sessionStorage.setItem(SESSION_KEY, JSON.stringify([id, viewerIdentity(config)]));
    return id;
  } catch {
    return "unverified";
  }
}

export function rememberedViewer(id: string): string | undefined {
  try {
    const stored = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
    if (Array.isArray(stored) && stored[0] === id && typeof stored[1] === "string") return stored[1];
  } catch {
    // A replacement WebView may not have access to the previous tab's storage.
  }
  return undefined;
}

const MODE_PARAM = "ring-view-mode";
const RINGING_UNTIL_PARAM = "ring-view-ringing-until";

export interface RingViewUrlState {
  liveEntity: string;
  recordingEntity: string;
  mode: CameraMode;
  ringingUntil?: number;
  cardId?: string;
}

export function currentUrl(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

// Notification links identify a saved card. Recovery links identify an exact
// media pair and optionally carry a session binding. Never combine the two.
export function notificationTarget(params = new URLSearchParams(window.location.search)) {
  const camera = params.get(CAMERA_PARAM);
  const mode = params.get(MODE_PARAM);
  if (!camera || !/^(camera|select)\.[a-z0-9_]+$/.test(camera)
    || (mode !== "live" && mode !== "last_recording")
    || params.getAll(CAMERA_PARAM).length !== 1 || params.getAll(MODE_PARAM).length !== 1
    || [LIVE_ENTITY_PARAM, RECORDING_ENTITY_PARAM, CARD_PARAM, RINGING_UNTIL_PARAM].some(key => params.has(key))) {
    return undefined;
  }
  return { camera, mode: mode as CameraMode };
}

export function decodeRingViewUrl(
  source: string | URLSearchParams = window.location.search,
): RingViewUrlState | undefined {
  const params = source instanceof URLSearchParams
    ? source
    : new URLSearchParams(source);
  if (params.has(CAMERA_PARAM)) return undefined;
  const liveEntity = params.get(LIVE_ENTITY_PARAM) ?? "";
  const recordingEntity = params.get(RECORDING_ENTITY_PARAM) ?? "";
  const mode = params.get(MODE_PARAM);
  if (
    (liveEntity && !/^camera\.[a-z0-9_]+$/.test(liveEntity))
    || (recordingEntity && !/^(camera|select)\.[a-z0-9_]+$/.test(recordingEntity))
    || !(mode === "live" ? liveEntity : recordingEntity)
    || (mode !== "live" && mode !== "last_recording")
  ) {
    return undefined;
  }

  const rawRingingUntil = params.get(RINGING_UNTIL_PARAM);
  const ringingUntil = rawRingingUntil === null
    ? undefined
    : Number(rawRingingUntil);
  return {
    liveEntity,
    recordingEntity,
    cardId: params.get(CARD_PARAM) ?? undefined,
    mode,
    ringingUntil:
      ringingUntil !== undefined && Number.isFinite(ringingUntil)
        ? ringingUntil
        : undefined,
  };
}

export function ringViewUrlMatchesConfig(
  state: RingViewUrlState | undefined,
  config: NormalizedConfig,
): state is RingViewUrlState {
  return state?.liveEntity === config.live_entity
    && state.recordingEntity === config.recording_entity;
}

export function createRingViewUrl(
  base: string,
  state: RingViewUrlState,
): string {
  const url = new URL(base, window.location.origin);
  url.searchParams.delete(CAMERA_PARAM);
  if (state.liveEntity) url.searchParams.set(LIVE_ENTITY_PARAM, state.liveEntity);
  else url.searchParams.delete(LIVE_ENTITY_PARAM);
  if (state.recordingEntity) url.searchParams.set(RECORDING_ENTITY_PARAM, state.recordingEntity);
  else url.searchParams.delete(RECORDING_ENTITY_PARAM);
  url.searchParams.set(MODE_PARAM, state.mode);
  if (state.cardId !== undefined) url.searchParams.set(CARD_PARAM, state.cardId);
  else url.searchParams.delete(CARD_PARAM);
  if (state.ringingUntil !== undefined && state.ringingUntil > Date.now()) {
    url.searchParams.set(RINGING_UNTIL_PARAM, String(state.ringingUntil));
  } else {
    url.searchParams.delete(RINGING_UNTIL_PARAM);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function removeRingViewUrl(base: string): string {
  const url = new URL(base, window.location.origin);
  url.searchParams.delete(CAMERA_PARAM);
  url.searchParams.delete(LIVE_ENTITY_PARAM);
  url.searchParams.delete(RECORDING_ENTITY_PARAM);
  url.searchParams.delete(MODE_PARAM);
  url.searchParams.delete(CARD_PARAM);
  url.searchParams.delete(RINGING_UNTIL_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function replaceCurrentUrl(
  url: string,
  refreshUrl?: string | null,
): void {
  try {
    const state = window.history.state && typeof window.history.state === "object"
      ? window.history.state
      : {};
    let nextState = state;
    if (refreshUrl === null) {
      const { refreshUrl: _discarded, ...rest } = state;
      nextState = rest;
    } else if (refreshUrl !== undefined) {
      nextState = { ...state, refreshUrl };
    }
    window.history.replaceState(
      nextState,
      "",
      url,
    );
  } catch {
    // A hardened or embedded browser may prevent History API updates.
  }
}
