import type { HassEntity, HomeAssistant } from "../types";
import { entityIsUnavailable } from "../utilities/entity-validation";
import {
  isRingMqttEventSelect, recordingEventMarker, recordingSourceMarker,
  recordingUrl, recordingUrlIsReady,
} from "../utilities/recording-source";

// Ring-MQTT checks selected events on a roughly minute-long cadence. Give a
// newly selected/transcoding event one complete refresh cycle before failing.
export const RECORDING_REFRESH_TIMEOUT_MS = 70_000;
const RECORDING_UNCHANGED_SETTLE_MS = 1_250;

type RecordingUpdateResult =
  | "updated"
  | "unchanged"
  | "timeout"
  | "failed"
  | "cancelled";

/** Preserve playback through signed URL rotation and wait for matching Event Select data. */
export class PlaybackController {
  constructor(private readonly current: () => HomeAssistant | undefined) {}

  // Playback belongs to an element, not the dialog: every replacement video
  // needs its own attempt, while repeated canplay events must not replay it.
  private activeClip?: { key: string; url: string; event?: string };
  public waitingForClipUrl = false;
  private supersededClipUrl?: string;
  public readonly started = new WeakSet<HTMLVideoElement>();
  private pendingRecordingUpdate?: {
    entityId: string;
    baseline?: string;
    option: string;
    url?: string;
    event?: string;
    requireNewEvent: boolean;
    timer: number;
    settleTimer?: number;
    resolve: (result: RecordingUpdateResult) => void;
  };

  public resetClip(close = false): void {
    this.waitingForClipUrl = false;
    this.activeClip = undefined;
    if (close) this.supersededClipUrl = undefined;
  }

  public stale(entity?: HassEntity): boolean {
    if (!this.supersededClipUrl) return false;
    if (recordingUrl(entity) === this.supersededClipUrl) return true;
    if (recordingUrlIsReady(entity)) this.supersededClipUrl = undefined;
    return false;
  }

  public source(id: string, session: number, entity: HassEntity | undefined,
    mounted: HTMLVideoElement | null, canRender: boolean) {
    const event = recordingEventMarker(entity);
    const key = `${id}:${session}:${event ?? ""}`;
    let url = recordingUrl(entity);
    if (event && this.activeClip?.key === key && mounted && this.started.has(mounted)) {
      url = this.activeClip.url;
    } else if (url && !this.waitingForClipUrl && canRender) {
      this.activeClip = { key, url, event };
    }
    return { clipKey: key, fallbackUrl: url };
  }

  // An Event Select can publish a new ID while still advertising the previous URL.
  public transition(id: string): "restart" | "wait" | undefined {
    const current = this.activeClip;
    const hass = this.current();
    if ((!this.waitingForClipUrl && !current?.event) || !hass) return;
    const entity = hass.states[id];
    if (entityIsUnavailable(entity) || !(isRingMqttEventSelect(hass, id)
      || hass.entities?.[id]?.platform === "ring")) return;
    const event = recordingEventMarker(entity);
    if (!this.waitingForClipUrl && (!event || event === current?.event)) return;
    if (event && recordingUrlIsReady(entity) && recordingUrl(entity) !== (this.supersededClipUrl ?? current?.url)) {
      this.supersededClipUrl = undefined;
      return "restart";
    }
    if (this.waitingForClipUrl) return;
    this.supersededClipUrl = current?.url;
    return "wait";
  }

  public select(hass: HomeAssistant, entityId: string, option: string, requireNewEvent: boolean,
    allowUnchangedReady: boolean): Promise<RecordingUpdateResult> {
    const baseline = recordingSourceMarker(hass.states[entityId]);
    const update = this.waitForRecordingUpdate(entityId, option, requireNewEvent, baseline);
    const pending = this.pendingRecordingUpdate!;
    void Promise.resolve().then(() => {
      if (pending !== this.pendingRecordingUpdate) return;
      return hass.callService!("select", "select_option", { option }, { entity_id: entityId });
    }).then(() => {
      if (!allowUnchangedReady || pending !== this.pendingRecordingUpdate) return;
      pending.settleTimer = window.setTimeout(() => {
        const current = this.current()?.states[entityId];
        if (pending === this.pendingRecordingUpdate && current?.state.trim() === option
          && recordingUrlIsReady(current) && recordingSourceMarker(current) === baseline) {
          this.finish("unchanged");
        }
      }, RECORDING_UNCHANGED_SETTLE_MS);
    }).catch(() => {
      if (pending === this.pendingRecordingUpdate) this.finish("failed");
    });
    return update;
  }

  private waitForRecordingUpdate(
    entityId: string,
    option: string,
    requireNewEvent: boolean,
    baseline?: string,
  ): Promise<RecordingUpdateResult> {
    this.finish("cancelled");
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.finish("timeout");
      }, RECORDING_REFRESH_TIMEOUT_MS);
      const entity = this.current()?.states[entityId];
      this.pendingRecordingUpdate = {
        entityId, baseline, option, requireNewEvent, timer, resolve,
        url: recordingUrl(entity), event: recordingEventMarker(entity),
      };
    });
  }

  public observeUpdate(): void {
    const pending = this.pendingRecordingUpdate;
    if (!pending) return;
    const entity = this.current()?.states[pending.entityId];
    const marker = recordingSourceMarker(entity);
    if (
      entity?.state.trim() === pending.option
      && marker !== undefined
      && marker !== pending.baseline
      && recordingUrl(entity) !== pending.url
      && (!pending.event || !pending.requireNewEvent
        || (!!recordingEventMarker(entity) && recordingEventMarker(entity) !== pending.event))
      && recordingUrlIsReady(entity)
    ) {
      this.finish("updated");
    }
  }

  public finish(result: RecordingUpdateResult): void {
    const pending = this.pendingRecordingUpdate;
    if (!pending) return;
    this.pendingRecordingUpdate = undefined;
    window.clearTimeout(pending.timer);
    if (pending.settleTimer !== undefined) {
      window.clearTimeout(pending.settleTimer);
    }
    pending.resolve(result);
  }
}
