import type { Ad } from "@/generated/prisma/client";
import { currentTime } from "@/lib/now";
import { isSlotInPast, parseDatedSlot, parseSlots } from "@/lib/slots";

export type SellerCalendarAd = Pick<Ad, "id" | "title" | "status" | "isPaused" | "timeSlots" | "claimedSlot" | "onTheWayAt"> & {
  claimedBy: { name: string } | null;
};
type Entry = { ad: SellerCalendarAd; slot: string; startHour: number; booked: boolean };
type Day = { date: string; entries: Entry[] };

/** Bookings occupy only their agreed slot; unbooked ads contribute their offered times. */
export function sellerCalendar(ads: SellerCalendarAd[], now = currentTime()) {
  const days = new Map<string, Entry[]>();
  const needsTimes: SellerCalendarAd[] = [];
  const needsConfirmation: SellerCalendarAd[] = [];
  for (const ad of ads) {
    const booked = ad.status === "CLAIMED";
    if (!booked && (ad.status !== "ACTIVE" || ad.isPaused)) continue;
    const slots = booked ? ad.claimedSlot ? [ad.claimedSlot] : [] : [...new Set(parseSlots(ad.timeSlots))];
    let added = false;
    for (const slot of slots) {
      const parsed = parseDatedSlot(slot);
      if (!parsed || isSlotInPast(slot, now)) continue;
      const entries = days.get(parsed.date) ?? [];
      entries.push({ ad, slot, startHour: parsed.startHour, booked });
      days.set(parsed.date, entries);
      added = true;
    }
    if (!added) (booked ? needsConfirmation : needsTimes).push(ad);
  }
  const ordered: Day[] = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, entries]) => ({
    date, entries: entries.sort((a, b) => a.startHour - b.startHour || a.ad.id.localeCompare(b.ad.id)),
  }));
  return { days: ordered, needsTimes, needsConfirmation };
}
