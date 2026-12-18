import { RecordingFrame, encodeRecordingFrame } from "../media/recording-frame";
import { localize, type TranslationKey } from "../localize";
import type { HomeAssistant } from "../types";
import type { ActionHost } from "./action-host";
import {
  buildSnapshotFilename,
  recordingMediaFolder,
  uploadRecordingFrame,
  findRingMqttSnapshotButton,
  isRingMqttSnapshotSource,
  selectSnapshotEntityId,
  snapshotCaptureMarker,
} from "../utilities/snapshot";

type SnapshotActionStatus = "idle" | "working" | "success" | "error";
const SNAPSHOT_SUCCESS_DURATION_MS = 2_000;
const SNAPSHOT_ERROR_DURATION_MS = 3_000;
const SNAPSHOT_REFRESH_TIMEOUT_MS = 15_000;
type SnapshotUpdateResult = "updated" | "timeout" | "cancelled";

function snapshotErrorKey(error: unknown): TranslationKey {
  const message = error instanceof Error
    ? error.message.toLowerCase()
    : String(error).toLowerCase();
  if (/timeout|timed out/.test(message)) return "snapshot.timeout";
  if (/unauthorized|forbidden|permission denied/.test(message)) {
    return "snapshot.permission_failed";
  }
  if (
    /cannot write|can't write|no access to path|read-only|readonly/.test(message)
  ) {
    return "snapshot.write_failed";
  }
  if (/connection|websocket|service api unavailable/.test(message)) {
    return "snapshot.connection_failed";
  }
  if (/no image|could not provide|not supported|snapshot unavailable/.test(message)) {
    return "snapshot.camera_failed";
  }
  if (/refresh control unavailable/.test(message)) {
    return "snapshot.refresh_unavailable";
  }
  return "snapshot.failed";
}

export class SnapshotController {
  constructor(
    private readonly host: ActionHost,
    private readonly live: () => boolean,
    private readonly dismissMenu: (restore?: boolean) => void,
  ) {}

  public readonly frame = new RecordingFrame(() => {
    this.dismissMenu(false);
    this.host.requestUpdate();
  });

  public recordingSaveProblem(): TranslationKey | undefined {
    const { hass, config } = this.host;
    if (!hass?.user?.is_admin) return "snapshot.admin_required";
    if (!hass.fetchWithAuth || hass.config?.components?.includes("media_source") === false
      || !config || !recordingMediaFolder(config.snapshot_directory)) return "snapshot.media_required";
    if (hass.connection?.connected === false) return "snapshot.connection_failed";
  }

  public readonly downloadFrame = () => this.captureFrame(false);
  public readonly saveFrame = () => this.captureFrame(true);

  private async captureFrame(save: boolean): Promise<void> {
    const { config, hass } = this.host;
    const video = this.frame.current();
    if (!video || !this.host.open || this.live() || !hass || !config?.show_snapshot_button
      || config.snapshotDisabled || this.download || this.status === "working"
      || (save && this.recordingSaveProblem())) return;
    this.dismissMenu();
    this.clearSnapshotFeedback();
    this.host.clearViewerFeedback("download");
    const request = new AbortController();
    this.download = request;
    if (save) this.status = "working";
    const token = ++this.snapshotActionToken;
    const source = video.currentSrc;
    const stream = video.srcObject;
    const active = () => this.download === request && this.host.open && !this.live()
      && video === this.frame.current() && source === video.currentSrc && stream === video.srcObject;
    const timer = window.setTimeout(() => request.abort(), SNAPSHOT_REFRESH_TIMEOUT_MS);
    try {
      const ms = Math.round(video.currentTime * 1000);
      const filename = buildSnapshotFilename(hass, config).split("/").pop()!
        .replace(/\.jpg$/i, `_frame_${ms}ms.jpg`);
      // Draw synchronously at selection. Encoding and upload can finish later.
      const blob = await encodeRecordingFrame(video);
      if (!active()) return;
      if (!blob?.size || blob.type !== "image/jpeg" || request.signal.aborted) throw new Error();
      if (!save) return this.saveImage(blob, filename);
      const folder = recordingMediaFolder(config.snapshot_directory);
      if (!folder || this.recordingSaveProblem()) throw new Error("Permission denied");
      await uploadRecordingFrame(this.host.hass!, folder, blob, filename, request.signal);
      if (active()) this.finishSnapshot(token);
    } catch (error) {
      if (!active()) return;
      const key = request.signal.aborted ? "snapshot.timeout" : snapshotErrorKey(error);
      const message = key === "snapshot.failed" ? "snapshot.frame_failed" : key;
      if (save) this.finishSnapshot(token, message);
      else this.downloadError(message);
      if (error instanceof DOMException && error.name === "SecurityError") this.frame.block();
    } finally {
      window.clearTimeout(timer);
      if (this.download === request) {
        this.download = undefined;
        if (this.status === "working") this.status = "idle";
      }
    }
  }

  private _status: SnapshotActionStatus = "idle";
  public get status() { return this._status; }
  private set status(value: SnapshotActionStatus) {
    if (this._status === value) return;
    this._status = value;
    this.host.requestUpdate();
  }
  private _download?: AbortController;
  public get download() { return this._download; }
  private set download(value: AbortController | undefined) {
    if (this._download === value) return;
    this._download = value;
    this.host.requestUpdate();
  }
  public message?: string;
  private downloadFeedbackTimer?: number;

  private snapshotFeedbackTimer?: number;
  private snapshotActionToken = 0;
  private pendingSnapshotUpdate?: {
    entityId: string;
    baseline?: number;
    timer: number;
    resolve: (result: SnapshotUpdateResult) => void;
  };

  public readonly downloadImage = async (): Promise<void> => {
    this.dismissMenu();
    const hass = this.host.hass;
    const entityId = this.entityId();
    if (!this.host.open || !this.live() || !this.host.config?.show_snapshot_button
      || this.download || !hass?.fetchWithAuth || !entityId || this.status === "working") return;
    this.host.clearViewerFeedback("download");
    const request = new AbortController();
    this.download = request;
    let timer: number | undefined;
    try {
      if (isRingMqttSnapshotSource(hass, entityId)
        && !await this.refreshSnapshot(hass, entityId, this.snapshotActionToken)) return;
      if (this.download !== request || !this.host.open) return;
      timer = window.setTimeout(() => request.abort(), 15000);
      const result = await hass.fetchWithAuth(`/api/camera_proxy/${encodeURIComponent(entityId)}`, {
        signal: request.signal, cache: "no-store",
      });
      if (!result.ok) throw new Error("Snapshot unavailable");
      const image = await result.blob();
      if (this.download !== request || !this.host.open) return;
      if (request.signal.aborted || !image.size || !/^image\/(jpeg|png|webp)$/i.test(image.type)) {
        throw new Error("Invalid snapshot response");
      }
      const extension = image.type === "image/jpeg" ? "jpg" : image.type.slice(6);
      this.saveImage(image, buildSnapshotFilename(hass, this.host.config).split("/").pop()!.replace(/jpg$/, extension));
    } catch {
      if (this.download !== request || !this.host.open) return;
      this.downloadError("snapshot.download_failed");
    } finally {
      window.clearTimeout(timer);
      if (this.download === request) this.download = undefined;
    }
  };

  private saveImage(image: Blob, filename: string): void {
    const link = document.createElement("a");
    const url = URL.createObjectURL(image);
    try {
      link.download = filename;
      link.href = url;
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  private downloadError(key: TranslationKey): void {
    this.host.setViewerFeedback("download", localize(this.host.hass, key), "error");
    window.clearTimeout(this.downloadFeedbackTimer);
    this.downloadFeedbackTimer = window.setTimeout(() => this.host.clearViewerFeedback("download"), 4000);
  }

  public entityId(): string | undefined {
    return this.host.hass && this.host.config
      ? selectSnapshotEntityId(this.host.hass, this.host.config)
      : undefined;
  }

  public async savePastFrame(frame?: { timestamp: string; camera: string }) {
    const { hass, config } = this.host;
    if (!hass?.callService || !config?.show_snapshot_button || config.snapshotDisabled
      || !this.host.open || this.live() || this.download || this.status === "working") return;
    this.dismissMenu();
    this.clearSnapshotFeedback();
    this.status = "working";
    const token = ++this.snapshotActionToken;
    if (!frame) return this.finishSnapshot(token, "snapshot.frame_failed");
    try {
      await hass.callService("reolink", "snapshot_past", {
        timestamp: frame.timestamp, filename: buildSnapshotFilename(hass, config),
      }, { entity_id: frame.camera });
      this.finishSnapshot(token);
    } catch {
      this.finishSnapshot(token, "snapshot.frame_failed");
    }
  }

  public readonly capture = async (): Promise<void> => {
    this.dismissMenu();
    const hass = this.host.hass;
    const config = this.host.config;
    const entityId = this.entityId();
    if (
      !hass
      || !config
      || !entityId
      || !this.host.open || !this.live() || !config.show_snapshot_button || this.download
      || this.status === "working"
    ) {
      return;
    }

    this.clearSnapshotFeedback();
    this.status = "working";
    const token = ++this.snapshotActionToken;

    try {
      if (hass.connection?.connected === false || !hass.callService) {
        throw new Error("Home Assistant service API unavailable");
      }
      if (isRingMqttSnapshotSource(hass, entityId)
        && !await this.refreshSnapshot(hass, entityId, token)) return;
      if (!this.host.open || token !== this.snapshotActionToken || this.entityId() !== entityId) return;
      await hass.callService(
        "camera",
        "snapshot",
        { filename: buildSnapshotFilename(hass, config) },
        { entity_id: entityId },
      );
      this.finishSnapshot(token);
    } catch (error) {
      this.finishSnapshot(token, snapshotErrorKey(error));
    }
  };

  private async refreshSnapshot(hass: HomeAssistant, id: string, token: number): Promise<boolean> {
    const button = findRingMqttSnapshotButton(hass, id);
    if (!button || !hass.callService) throw new Error("Ring-MQTT snapshot refresh control unavailable");
    const baseline = snapshotCaptureMarker(hass, id);
    const update = this.waitForSnapshotUpdate(id, baseline);
    let timer: number | undefined;
    try {
      const [, result] = await Promise.race([
        Promise.all([hass.callService("button", "press", {}, { entity_id: button }), update]),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error("Snapshot refresh timed out")), SNAPSHOT_REFRESH_TIMEOUT_MS);
        }),
      ]);
      if (token !== this.snapshotActionToken || !this.host.open || result === "cancelled") return false;
      const marker = this.host.hass && snapshotCaptureMarker(this.host.hass, id);
      if (result !== "updated" || marker === undefined || (baseline !== undefined && marker <= baseline)) {
        throw new Error("Snapshot refresh timed out");
      }
      if (this.entityId() !== id) throw new Error("Snapshot source changed");
      return true;
    } finally {
      window.clearTimeout(timer);
      if (token === this.snapshotActionToken) this.finishPendingSnapshotUpdate("cancelled");
    }
  }

  private finishSnapshot(token: number, error?: TranslationKey): void {
    if (token !== this.snapshotActionToken || !this.host.open) return;
    const message = localize(this.host.hass, error ?? "snapshot.saved");
    this.status = error ? "error" : "success";
    this.message = message;
    this.host.setViewerFeedback("snapshot", message, error ? "error" : "status");
    this.snapshotFeedbackTimer = window.setTimeout(() => {
      if (token !== this.snapshotActionToken) return;
      this.snapshotFeedbackTimer = undefined;
      this.clearSnapshotFeedback();
    }, error ? SNAPSHOT_ERROR_DURATION_MS : SNAPSHOT_SUCCESS_DURATION_MS);
  }

  private clearSnapshotFeedback(): void {
    if (this.snapshotFeedbackTimer !== undefined) {
      window.clearTimeout(this.snapshotFeedbackTimer);
      this.snapshotFeedbackTimer = undefined;
    }
    this.message = undefined;
    this.host.clearViewerFeedback("snapshot");
    if (["success", "error"].includes(this.status)) {
      this.status = "idle";
    }
  }

  public reset(): void {
    this.frame.bind(undefined);
    this.dismissMenu(false);
    this.download?.abort();
    this.download = undefined;
    window.clearTimeout(this.downloadFeedbackTimer);
    this.host.clearViewerFeedback("download");
    this.finishPendingSnapshotUpdate("cancelled");
    this.clearSnapshotFeedback();
    this.snapshotActionToken += 1;
    this.status = "idle";
  }

  private waitForSnapshotUpdate(
    entityId: string,
    baseline?: number,
  ): Promise<SnapshotUpdateResult> {
    this.finishPendingSnapshotUpdate("cancelled");
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.finishPendingSnapshotUpdate("timeout");
      }, SNAPSHOT_REFRESH_TIMEOUT_MS);
      this.pendingSnapshotUpdate = { entityId, baseline, timer, resolve };
    });
  }

  public observeUpdate(): void {
    const pending = this.pendingSnapshotUpdate;
    if (!pending || !this.host.hass) return;
    const marker = snapshotCaptureMarker(this.host.hass, pending.entityId);
    if (marker !== undefined && (pending.baseline === undefined || marker > pending.baseline)) {
      this.finishPendingSnapshotUpdate("updated");
    }
  }

  private finishPendingSnapshotUpdate(result: SnapshotUpdateResult): void {
    const pending = this.pendingSnapshotUpdate;
    if (!pending) return;
    this.pendingSnapshotUpdate = undefined;
    window.clearTimeout(pending.timer);
    pending.resolve(result);
  }

}
