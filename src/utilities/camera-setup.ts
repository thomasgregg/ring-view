import type { HomeAssistant } from "../types";

export function sameCamera(hass: HomeAssistant, a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const device = (id: string) => hass.entities?.[id]?.device_id;
  if (device(a) && device(a) === device(b)) return true;
  const addresses = (id: string) => {
    const entry = hass.devices?.[device(id) ?? ""];
    const keys = [...entry?.connections ?? [], ...entry?.identifiers ?? []]
      .filter(([domain]) => ["mac", "ring", "mqtt"].includes(domain)).map(([, key]) => key);
    const unique = hass.entities?.[id]?.unique_id?.match(/^([a-f\d]{12})_/i);
    if (unique) keys.push(unique[1]!);
    return keys.map(key => key.replace(/[:-]/g, "").toLowerCase()).filter(key => /^[a-f\d]{12}$/.test(key));
  };
  const ids = addresses(a);
  return ids.length > 0 && addresses(b).some(key => ids.includes(key));
}
