import type { HomeAssistant } from "../types";
import { languageCode, localize } from "../localize";
import { fileTime, reolinkDay, type Recording } from "./history";

export interface HistoryRow {
  item: Recording;
  label: string;
  detail?: string;
  day?: boolean;
  order?: number;
}

export function historyRows(hass: HomeAssistant, items: Recording[], now = Date.now()): HistoryRow[] {
  const language = languageCode(hass);
  const zone = hass.config?.time_zone;
  // Format the recorder's wall clock as-is. Convert only "now" to its calendar.
  let today: number | undefined;
  const date = new Intl.DateTimeFormat(language, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const time = new Intl.DateTimeFormat(language, { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const rows = items.map((item): HistoryRow => {
    const day = reolinkDay(item);
    if (Number.isFinite(day)) {
      if (today === undefined) {
        try {
          const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" })
            .formatToParts(now);
          const part = (key: string) => parts.find(p => p.type === key)?.value ?? "";
          today = fileTime(part("year") + part("month") + part("day") + "000000");
        } catch { today = NaN; }
      }
      const label = today === day ? localize(hass, "history.today")
        : today - day === 86400000 ? localize(hass, "history.yesterday")
        : new Date(today).getUTCFullYear() === new Date(day).getUTCFullYear()
          ? date.format(day) : new Date(day).toLocaleDateString(language, { timeZone: "UTC", dateStyle: "long" });
      return { item, label, order: day, day: true };
    }
    if (item.video && item.id.startsWith("media-source://reolink/FILE|")) {
      const parts = item.id.split("|");
      const start = fileTime(parts[5] ?? "");
      const end = fileTime(parts[6] ?? "");
      if (parts.length === 7 && end > start) {
        const seconds = (end - start) / 1000;
        const pad = (v: number) => String(v).padStart(2, "0");
        const hours = Math.floor(seconds / 3600);
        const detail = (hours ? hours + ":" : "") + pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
        return { item, label: time.format(start), detail, order: start };
      }
    }
    return { item, label: item.title, order: item.started };
  });
  // Keep the provider's order for mixed folders, pinned events and unknown identifiers.
  return rows.every(row => Number.isFinite(row.order) && row.day === rows[0]?.day)
    ? rows.sort((a, b) => b.order! - a.order!) : rows;
}
