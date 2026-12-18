import type { MediaItem } from "./history";

// Protect and Shelly already supply a local clock. Converting it to an
// instant would require guessing the date order or a daylight-saving offset.
export type MediaTiming = ({ startMs: number } | { clock: string; date: string }) & {
  seconds: number;
  description: string;
};

export function fileTime(s: string) {
  if (!/^\d{14}$/.test(s)) return NaN;
  const iso = s.replace(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/, "$1-$2-$3T$4:$5:$6");
  const ms = Date.parse(iso + "Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(iso) ? ms : NaN;
}

// Accept explicit offsets or modern Unix timestamps. Never interpret a naive
// timestamp in the browser's zone or guess a date from a file name.
function instant(value: unknown): number | undefined {
  if (typeof value === "number") {
    if (value >= 1e9 && value < 1e10) return value * 1000;
    if (value >= 1e12 && value < 1e13) return value;
  }
  if (typeof value !== "string") return;
  const iso = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.exec(value);
  if (!iso) return;
  const ms = Date.parse(value);
  if (Number.isFinite(ms) && new Date(iso[1]!).toISOString().startsWith(iso[1]!)) return ms;
}

export function mediaTiming(item: MediaItem, domain: string): MediaTiming | undefined {
  const event = domain === "frigate" ? item.frigate?.event : undefined;
  const source = event ?? item;
  const startMs = instant(source.start_time);
  if (startMs === undefined) {
    // Match only the title formats produced by these HA integrations.
    if (source.start_time !== undefined || source.end_time !== undefined || event) return;
    if (domain === "unifiprotect" && /^media-source:\/\/unifiprotect\/[\w-]+:event:[\w-]+$/.test(item.media_content_id)) {
      return protectTiming(item.title);
    }
    if (domain === "shelly") return shellyTiming(item.title);
    return;
  }
  if (source.end_time === null) return;
  const endMs = instant(source.end_time);
  // A missing end on a Frigate event may mean detection is still in progress.
  const seconds = endMs !== undefined ? (endMs - startMs) / 1000
    : !event && item.end_time === undefined ? item.duration : undefined;
  if (!validDuration(seconds)) return;
  // Retain Frigate's detection class and confidence without repeating its clock.
  const description = event ? item.title?.match(/\[\d+s, (.+)\]$/)?.[1] : undefined;
  return { startMs, seconds, description: description ?? item.title };
}

function validDuration(value: unknown): value is number {
  return typeof value === "number" && value > 0 && Number.isSafeInteger(Math.floor(value));
}

export function durationLabel(seconds: number) {
  if (seconds < 1) return "<00:01";
  const pad = (v: number) => String(Math.floor(v)).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ":" : "") + pad((seconds / 60) % 60) + ":" + pad(seconds % 60);
}

// HA Protect uses strftime("%x %X") followed by _format_duration and
// the event type. Keep the date verbatim, as its month/day order is unknown.
function protectTiming(title: string): MediaTiming | undefined {
  const match = /^(\S{6,10}) ((?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d) (?:(\d{1,6})h )?(?:([1-5]?\d)m )?(?:([1-5]?\d)s )?(Ring Event|Motion Event|(?:Object|Audio) Detection - .+)$/.exec(title);
  if (!match) return;
  const [, date, clock, h, m, s, event] = match;
  if (!date || !clock || !event || !validProtectDate(date)) return;
  const seconds = Number(h || 0) * 3600 + Number(m || 0) * 60 + Number(s || 0);
  if (seconds > 0) return { clock, date, seconds, description: event };
}

function validProtectDate(date: string) {
  const match = /^(\d{4}|\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(date);
  if (!match) return false;
  const [, first, , middle, last] = match;
  const valid = (year: string, month: string, day: string) => {
    const yyyy = year.length === 2 ? "20" + year : year;
    return Number.isFinite(fileTime(yyyy + month.padStart(2, "0") + day.padStart(2, "0") + "000000"));
  };
  if (!first || !middle || !last) return false;
  if (first.length === 4) return valid(first, middle, last);
  return valid(last, first, middle) || valid(last, middle, first);
}

// Shelly storage publishes HA-local time, trigger and duration in seconds.
function shellyTiming(title: string): MediaTiming | undefined {
  const match = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) - (.+) - (\d+(?:\.\d+)?)s$/.exec(title);
  if (!match) return;
  const [, date, clock, trigger, duration] = match;
  if (!clock || !date || !trigger) return;
  const start = fileTime((date + clock).replace(/[-:]/g, ""));
  const seconds = Number(duration);
  if (Number.isFinite(start) && validDuration(seconds)) {
    return { clock, date, seconds, description: trigger };
  }
}
