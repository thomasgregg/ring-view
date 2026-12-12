import type { HomeAssistant, TalkbackProvider } from "../types";
import { supportsRingTalkback } from "../utilities/entity-validation";
import { ensureNativeCameraAvailable } from "./native-camera-adapter";

export type ActiveTalkback = "home_assistant" | "ring_view" | "none";

async function supportsNativeTalkback(hass: HomeAssistant, entityId: string): Promise<boolean> {
  const definition = customElements.get("ha-camera-stream");
  if (!definition && !await ensureNativeCameraAvailable()) return false;
  const stream = customElements.get("ha-camera-stream");
  if (typeof stream?.prototype.toggleMicrophone !== "function") return false;
  const capabilities = await hass.callWS<{
    two_way_audio?: boolean;
    frontend_stream_types?: string[];
  }>({ type: "camera/capabilities", entity_id: entityId });
  return capabilities?.two_way_audio === true
    && Array.isArray(capabilities.frontend_stream_types)
    && capabilities.frontend_stream_types.includes("web_rtc");
}

export function hasRingTalkbackFallback(
  hass: HomeAssistant, entityId: string, preference: TalkbackProvider,
): boolean {
  return preference !== "home_assistant" && supportsRingTalkback(hass, entityId);
}

export async function resolveTalkbackProvider(
  hass: HomeAssistant, entityId: string, preference: TalkbackProvider,
): Promise<ActiveTalkback> {
  const fallback = hasRingTalkbackFallback(hass, entityId, preference)
    ? "ring_view" : "none";
  if (preference === "ring_view") return fallback;
  // A disconnected socket or an unloaded frontend must not hold up Live indefinitely.
  let timer: number | undefined;
  try {
    const supported = await Promise.race([
      supportsNativeTalkback(hass, entityId),
      new Promise<false>((resolve) => { timer = window.setTimeout(() => resolve(false), 2500); }),
    ]);
    return supported ? "home_assistant" : fallback;
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timer);
  }
}
