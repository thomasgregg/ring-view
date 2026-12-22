// Mirror HA frontend's external_app/camera_microphone_stream contract.
// The app owns the microphone and the separate audio-only WebRTC session.
export interface CompanionBridge {
  config?: { webrtc?: { hasCameraMicrophoneStream?: boolean } };
  sendMessage(message: {
    type: "webrtc/stream/start";
    payload: { stream_type: "microphone"; entity_id: string };
  }): Promise<{ session_id: string }>;
  fireMessage(message: { type: "webrtc/stream/stop"; payload: { session_id: string } }): void;
}

export function companionBridge(external?: CompanionBridge): CompanionBridge | undefined {
  return !window.isSecureContext && external?.config?.webrtc?.hasCameraMicrophoneStream === true
    && typeof external.sendMessage === "function" && typeof external.fireMessage === "function"
    ? external : undefined;
}

type Result = "on" | "interrupted" | "denied" | "failed";

export class CompanionMicrophone {
  private session?: string;
  private cancelled = false;

  constructor(private readonly bridge: CompanionBridge, private readonly report: (result: Result) => void) {}

  get state() { return this.session ? "on" : "connecting"; }

  async start(entityId: string): Promise<void> {
    try {
      const { session_id } = await this.bridge.sendMessage({
        type: "webrtc/stream/start", payload: { stream_type: "microphone", entity_id: entityId },
      });
      if (!session_id || typeof session_id !== "string") throw new Error("Missing microphone session");
      this.session = session_id;
    } catch (error) {
      if (!this.cancelled) this.ended((error as { code?: string } | null)?.code);
      return;
    }
    // HA only returns the ID once connected. A released hold must stop
    // its own late session even after the player has been removed.
    if (this.cancelled) return this.stop();
    window.addEventListener("webrtc-stream-stopped", this.stopped);
    this.report("on");
  }

  private stopped = (event: Event): void => {
    const detail = (event as CustomEvent<{ session_id: string; code?: string }>).detail;
    if (this.session && detail?.session_id === this.session) this.ended(detail.code);
  };

  private ended(code?: string): void {
    this.session = undefined;
    this.stop();
    this.report(code === "interrupted" ? "interrupted" : code === "microphone_denied" ? "denied" : "failed");
  }

  stop(): void {
    this.cancelled = true;
    window.removeEventListener("webrtc-stream-stopped", this.stopped);
    const session_id = this.session;
    this.session = undefined;
    if (session_id) {
      try {
        this.bridge.fireMessage({ type: "webrtc/stream/stop", payload: { session_id } });
      } catch {
        this.report("failed");
      }
    }
  }
}
