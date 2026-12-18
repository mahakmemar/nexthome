// Time slots a poster offers and a helper picks from.
//
// Every ad offers between 1 and MAX_TIME_SLOTS dated two-hour slots, which can be on different
// days. There is no "as soon as possible" or "anytime": a pick-up always has a time.
// A helper claims an ad by picking exactly one of the offered slots.
//
// Slot formats stored on Ad.timeSlots (a JSON list of strings):
//   "2026-11-27@21-23"            a date and a two-hour slot (local time)
//   "21-22"                       legacy slot with no date: "today" 21-23, "tomorrow" 00-08
//                                 (only read for old data; new ads can't use it)
//
// Dated slots are read in one fixed time zone, APP_TIME_ZONE, wherever the server or the browser
// happens to be. (A server often runs on UTC, 8 hours ahead of BC, which made "today" and
// "has this slot passed" wrong in the evenings.) A multi-region app would store a zone per ad.

import { currentTime } from "@/lib/now";

export const APP_TIME_ZONE = "America/Vancouver";

export const MAX_TIME_SLOTS = 30;
export const PICKUP_SLOT_HOURS = 2;

/** A poster can offer dates from today up to this many days (today included). */
export const BOOKING_WINDOW_DAYS = 14;

/** Hours a poster can offer on a date: the slot starts between 07:00 and 21:00. */
export const FIRST_START_HOUR = 7;
export const LAST_START_HOUR = 21;

// Legacy undated slots (older ads and demo data still use these).
export const TODAY_SLOTS = ["21-22", "22-23", "23-00"];
export const TOMORROW_SLOTS = [
  "00-01",
  "01-02",
  "02-03",
  "03-04",
  "04-05",
  "05-06",
  "06-07",
  "07-08",
  "08-09",
];
const LEGACY_SLOTS = [...TODAY_SLOTS, ...TOMORROW_SLOTS];

const pad = (n: number) => String(n).padStart(2, "0");

// ---------- dates ----------

const zoneFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The wall clock in APP_TIME_ZONE at the moment `d`. */
export function zonedParts(d: Date) {
  const get: Record<string, number> = {};
  for (const part of zoneFormat.formatToParts(d)) {
    if (part.type !== "literal") get[part.type] = Number(part.value);
  }
  return { y: get.year, mo: get.month, d: get.day, h: get.hour, mi: get.minute, s: get.second };
}

/** The moment when the wall clock in APP_TIME_ZONE reads this date and time (month is 1-12). */
export function zonedTime(y: number, mo: number, d: number, h = 0, mi = 0) {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (ms: number) => {
    const p = zonedParts(new Date(ms));
    return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
  };
  let guess = wall - offsetAt(wall);
  guess = wall - offsetAt(guess); // again, in case the first guess was across a clock change
  return new Date(guess);
}

/** Calendar date in APP_TIME_ZONE as YYYY-MM-DD. */
export function localDateString(d: Date) {
  const p = zonedParts(d);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
}

/** The date `days` after `date` (both YYYY-MM-DD). Plain calendar arithmetic, no zone involved. */
export function addDays(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

export function makeDatedSlot(date: string, startHour: number) {
  return `${date}@${pad(startHour)}-${pad((startHour + PICKUP_SLOT_HOURS) % 24)}`;
}

const DATED = /^(\d{4})-(\d{2})-(\d{2})@(\d{2})-(\d{2})$/;

export function parseDatedSlot(slot: string) {
  const m = DATED.exec(slot);
  if (!m) return null;
  const [y, mo, d, start, end] = m.slice(1).map(Number);
  const durationHours = (end - start + 24) % 24;
  // Preserve the agreed duration of older one-hour offers and bookings.
  if (start > 23 || end > 23 || (durationHours !== 1 && durationHours !== PICKUP_SLOT_HOURS)) return null;
  // Reject dates that don't exist, such as 2026-02-30.
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, startHour: start, endHour: end, durationHours, y, mo, d };
}

/** When a dated slot ends (a slot ending at 00 ends at midnight, the next day). */
export function slotEnd(slot: string) {
  const p = parseDatedSlot(slot);
  return p ? zonedTime(p.y, p.mo, p.d, p.startHour + p.durationHours) : null;
}

/** True for a dated slot that has already finished. Legacy undated slots never expire. */
export function isSlotInPast(slot: string, now = currentTime()) {
  const end = slotEnd(slot);
  return end ? end.getTime() <= now.getTime() : false;
}

// ---------- checks ----------

export function isValidSlot(slot: string) {
  return LEGACY_SLOTS.includes(slot) || parseDatedSlot(slot) !== null;
}

/** Parse the JSON string stored on Ad.timeSlots into a clean list. */
export function parseSlots(raw: string | null | undefined): string[] {
  try {
    const parsed: unknown = JSON.parse(raw || "[]");
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Validate the slots a poster is offering. Returns the cleaned list, or an
 * error message. Rules: 1 to MAX_TIME_SLOTS unique dated slots (every ad needs a time, so
 * "as soon as possible" and "anytime" no longer exist); each must be in the future and within
 * the booking window.
 */
export function validateOfferedSlots(
  input: unknown,
  now = currentTime(),
): { ok: true; slots: string[] } | { ok: false; error: string; passed?: string[] } {
  if (!Array.isArray(input) || !input.every((s) => typeof s === "string")) {
    return { ok: false, error: "timeSlots must be a list of slots" };
  }
  const slots = [...new Set(input as string[])];
  if (slots.length === 0) {
    return { ok: false, error: "Select at least one time slot" };
  }
  // New ads use dated slots only. Older undated slots (and "asap"/"anytime") are rejected.
  if (slots.some((s) => parseDatedSlot(s) === null)) {
    return { ok: false, error: "Unknown time slot" };
  }
  if (slots.length > MAX_TIME_SLOTS) {
    return { ok: false, error: `You can offer up to ${MAX_TIME_SLOTS} time slots` };
  }

  const today = localDateString(now);
  const lastDay = addDays(today, BOOKING_WINDOW_DAYS - 1);
  // Say which times have passed, so the person can be shown exactly what to drop.
  const passed = slots.filter((slot) => isSlotInPast(slot, now));
  if (passed.length > 0) {
    return { ok: false, error: "A time slot you picked has already passed", passed };
  }
  for (const slot of slots) {
    const dated = parseDatedSlot(slot);
    if (!dated) continue;
    if (dated.date > lastDay) {
      return { ok: false, error: `Time slots can be at most ${BOOKING_WINDOW_DAYS} days ahead` };
    }
  }
  return { ok: true, slots };
}

// ---------- display ----------

/** "Today", "Tomorrow", or e.g. "Fri 27 Nov". */
export function dayLabel(date: string, now = currentTime()) {
  const today = localDateString(now);
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-GB", {
    timeZone: "UTC", // the date itself, not a moment: no zone may shift it
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** "21:00–22:00" for a dated or legacy slot. */
export function hoursLabel(slot: string) {
  const dated = parseDatedSlot(slot);
  const [from, to] = dated
    ? [pad(dated.startHour), pad(dated.endHour)]
    : slot.split("-");
  return `${from}:00–${to}:00`;
}

/** Human-readable label, e.g. "Fri 27 Nov 21:00–22:00" or "Today 21:00–22:00". */
export function slotLabel(slot: string, now = currentTime()) {
  const dated = parseDatedSlot(slot);
  if (dated) return `${dayLabel(dated.date, now)} ${hoursLabel(slot)}`;
  if (TODAY_SLOTS.includes(slot)) return `Today ${hoursLabel(slot)}`;
  if (TOMORROW_SLOTS.includes(slot)) return `Tomorrow ${hoursLabel(slot)}`;
  return slot;
}

/** Dated slots in time order, then legacy slots. */
export function sortSlots(slots: string[]) {
  const key = (slot: string) => {
    const dated = parseDatedSlot(slot);
    if (dated) return `1-${dated.date}-${pad(dated.startHour)}`;
    return `2-${String(LEGACY_SLOTS.indexOf(slot)).padStart(3, "0")}`;
  };
  return [...slots].sort((a, b) => key(a).localeCompare(key(b)));
}

/** Slots grouped by day, in time order, for showing as a picker. */
export function groupSlotsByDay(slots: string[], now = currentTime()) {
  const groups: { key: string; title: string; items: { slot: string; label: string }[] }[] = [];
  for (const slot of sortSlots(slots)) {
    const dated = parseDatedSlot(slot);
    const key = dated ? dated.date : TODAY_SLOTS.includes(slot) ? "legacy-today" : "legacy-tomorrow";
    const title = dated
      ? dayLabel(dated.date, now)
      : TODAY_SLOTS.includes(slot)
        ? "Today"
        : "Tomorrow";
    let group = groups.find((g) => g.key === key);
    if (!group) groups.push((group = { key, title, items: [] }));
    group.items.push({ slot, label: hoursLabel(slot) });
  }
  return groups;
}

// ---------- where a booking stands ----------

/**
 * Where a booking stands at `now`:
 *   "before"   the booked time hasn't started yet
 *   "during"   it is the booked time now
 *   "after"    the booked time is over (the poster can rate it; it may be released)
 *   "undated"  an old booking with no date (before every ad needed a dated time slot)
 */
export type BookingPhase = "before" | "during" | "after" | "undated";

export function bookingPhase(slot: string | null | undefined, now = currentTime()): BookingPhase {
  const dated = slot ? parseDatedSlot(slot) : null;
  if (!slot || !dated) return "undated";
  const start = zonedTime(dated.y, dated.mo, dated.d, dated.startHour);
  if (now.getTime() < start.getTime()) return "before";
  return isSlotInPast(slot, now) ? "after" : "during";
}

/** When the buyer can say "I'm on the way": from `remindBeforeMs` before a dated slot until it ends. */
export function onTheWayWindow(slot: string | null | undefined, remindBeforeMs: number) {
  const dated = slot ? parseDatedSlot(slot) : null;
  if (!dated) return null; // an old undated booking can say it at any time
  const start = zonedTime(dated.y, dated.mo, dated.d, dated.startHour);
  return { opens: new Date(start.getTime() - remindBeforeMs), closes: slotEnd(slot!)! };
}

/** True when the buyer should be asked "If you're on the way, notify the seller". */
export function canSayOnTheWay(slot: string | null | undefined, remindBeforeMs: number, now = currentTime()) {
  const window = onTheWayWindow(slot, remindBeforeMs);
  if (!window) return true;
  return now.getTime() >= window.opens.getTime() && now.getTime() < window.closes.getTime();
}

/** The badge on an ad card for a booked ad. */
export function bookingBadge(onTheWay: boolean) {
  return onTheWay ? "HELP'S ON THE WAY" : "BOOKED";
}

/**
 * What everyone except the person who booked sees about a booking. The buyer is only "on the
 * way" once they have said so; until then the seller sees when it is booked for.
 */
export function bookingStatusSentence(
  name: string,
  slot: string | null | undefined,
  onTheWay: boolean,
  now = currentTime(),
) {
  if (onTheWay) return `${name} is on the way to pick this up.`;
  const label = slot ? slotLabel(slot, now) : "";
  switch (bookingPhase(slot, now)) {
    case "before":
      return `${name} has booked this for ${label}.`;
    case "during":
      return `${name} has booked this for ${label}, but hasn't said they're on the way yet.`;
    case "after":
      return `${name} was booked for ${label}, and that time has passed.`;
    default:
      return label ? `${name} has booked this for ${label}.` : `${name} has booked this.`;
  }
}

/**
 * Sentence for the helper who booked: "You have booked Today 21:00–22:00 to pick
 * up this item."
 */
export function bookedSentence(slot: string | null | undefined) {
  if (slot) return `You have booked ${slotLabel(slot)} to pick up this item.`;
  return "You have booked this item for pick-up.";
}
