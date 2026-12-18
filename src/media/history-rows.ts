import type { HomeAssistant } from "../types";
import { languageCode, localize } from "../localize";
import { durationLabel } from "./history-timing";
import { fileTime, reolinkDay, type Recording } from "./history";

export interface HistoryRow {
  item: Recording;
  label: string;
  detail?: string;
  supporting?: string;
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
  // Epoch times represent instants, unlike the already-local Reolink and Protect clocks.
  let local: { date: Intl.DateTimeFormat; time: Intl.DateTimeFormat } | undefined;
  if (zone && items.some(item => item.timing && "startMs" in item.timing)) {
    try {
      local = {
        date: new Intl.DateTimeFormat(language, { timeZone: zone, dateStyle: "short" }),
        time: new Intl.DateTimeFormat(language, { timeZone: zone, timeStyle: "medium", hourCycle: "h23" }),
      };
    } catch { /* Keep the provider title if the HA time zone is invalid. */ }
  }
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
        return { item, label: time.format(start), detail: durationLabel((end - start) / 1000), order: start };
      }
    }
    if (item.video && !item.ongoing && item.timing) {
      const timing = item.timing;
      const detail = durationLabel(timing.seconds);
      if ("clock" in timing) {
        return { item, label: timing.clock, detail, supporting: timing.date + " · " + timing.description };
      }
      if (local) {
        const { startMs, description } = timing;
        return { item, label: local.time.format(startMs), detail,
          supporting: [local.date.format(startMs), description].filter(Boolean).join(" · "), order: startMs };
      }
    }
    return { item, label: item.title, order: item.started === undefined ? undefined : item.started * 1000 };
  });
  // Keep the provider's order for mixed folders, pinned events and unknown identifiers.
  return rows.every(row => Number.isFinite(row.order) && row.day === rows[0]?.day)
    ? rows.sort((a, b) => b.order! - a.order!) : rows;
}
