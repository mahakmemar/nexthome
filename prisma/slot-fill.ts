// Shared by the seed scripts and prisma/ensure-slots.ts: builds dated two-hour time slots.
// Standalone on purpose (no "@/" imports), so tsx can run it without the Next.js setup.
//
// Every ad offers between 3 and 5 dated slots in the next few days. Which ones is decided
// by a number (the `seed`), so the same ad always gets the same slots.

const HOURS = [9, 10, 11, 13, 14, 15, 16, 17, 18];
const pad = (n: number) => String(n).padStart(2, "0");

export function localDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function datedSlot(date: string, startHour: number) {
  return `${date}@${pad(startHour)}-${pad((startHour + 2) % 24)}`;
}

/** The end of a dated slot, or null when `slot` isn't a dated slot. */
export function slotEndsAt(slot: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})@(\d{2})-(\d{2})$/.exec(slot);
  if (!m) return null;
  const [y, mo, d, start, end] = m.slice(1).map(Number);
  const duration = (end - start + 24) % 24;
  if (start > 23 || end > 23 || (duration !== 1 && duration !== 2)) return null;
  return new Date(y, mo - 1, d, start + duration, 0);
}

/** A number from a text, so the same id always picks the same slot count and times. */
export function seedFrom(text: string) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** How many slots an ad with this seed offers: 3, 4 or 5. */
export function slotCountFor(seed: number) {
  return 3 + (seed % 3);
}

/**
 * `count` different dated slots, from tomorrow on, spread over a few days.
 * Slots in `avoid` are skipped, so new ones can be added next to the ones an ad already has.
 */
export function futureSlots(count: number, seed: number, from = new Date(), avoid: string[] = []) {
  const out: string[] = [];
  for (let i = 0; out.length < count && i < 200; i++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1 + ((seed + i) % 3) + Math.floor(i / 9), 12);
    const slot = datedSlot(localDate(day), HOURS[(seed * 3 + i * 2) % HOURS.length]);
    if (!out.includes(slot) && !avoid.includes(slot)) out.push(slot);
  }
  return out;
}
