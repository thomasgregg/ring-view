import type { HomeAssistant, NormalizedConfig } from "../types";

// Read the current HA snapshot at each async boundary. Controllers must
// never retain a previous dialog's camera, lock, or permissions.
export interface ActionHost {
  readonly hass?: HomeAssistant;
  readonly config?: NormalizedConfig;
  readonly open: boolean;
  requestUpdate(): void;
  setViewerFeedback(source: "door" | "snapshot" | "download", message: string, kind: "status" | "error"): void;
  clearViewerFeedback(source: "door" | "snapshot" | "download"): void;
}
