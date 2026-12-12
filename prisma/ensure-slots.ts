// Fills missing availability with 3 to 5 dated slots and preserves up to 10 existing slots.
//
//   npm run slots:ensure                      the normal database (dev.db), from today
//   npm run slots:ensure:simulate             simulate.db, from the simulate clock (5 Dec 2026)
//
// What it does to each ad:
//   - keeps the dated slots it already has that haven't passed yet, plus the slot a helper
//     booked (even if that time has passed: the poster may still need to rate it)
//   - drops "asap", "anytime" and old undated slots (every ad now needs a real time)
//   - adds new future slots until it has 3, 4 or 5 (picked from the ad's id, so it is stable)
//   - if the ad is booked and the booked slot isn't a dated one, books the earliest slot
// Safe to run again: an ad that already has 3 to 10 future dated slots is left alone.

import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { futureSlots, seedFrom, slotCountFor, slotEndsAt } from "./slot-fill";
import { MAX_TIME_SLOTS } from "../src/lib/slots";

const url = process.env.DATABASE_URL ?? "file:./dev.db";
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

// Simulate mode runs on a frozen clock, so measure "future" from there.
const now = process.env.SLOT_NOW ? new Date(process.env.SLOT_NOW) : new Date();

function parse(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}

async function main() {
  console.log(`Database ${url}, counting from ${now.toISOString()}`);
  const ads = await db.ad.findMany({ select: { id: true, status: true, timeSlots: true, claimedSlot: true } });
  const histogram: Record<number, number> = {};
  let changed = 0;

  for (const ad of ads) {
    const bookedSlot = ad.claimedSlot && slotEndsAt(ad.claimedSlot) ? ad.claimedSlot : null;
    const offered = parse(ad.timeSlots);
    const keep = offered.filter((s) => {
      const end = slotEndsAt(s);
      return end !== null && (end.getTime() > now.getTime() || s === bookedSlot);
    });
    if (bookedSlot && !keep.includes(bookedSlot)) keep.push(bookedSlot);

    const wanted = Math.min(MAX_TIME_SLOTS, Math.max(keep.length, slotCountFor(seedFrom(ad.id))));
    // Above the limit? Keep the booked slot and the earliest others.
    const trimmed = [...keep].sort().slice(0, MAX_TIME_SLOTS);
    if (bookedSlot && !trimmed.includes(bookedSlot)) trimmed[trimmed.length - 1] = bookedSlot;
    const slots = [...trimmed];
    if (slots.length < wanted) slots.push(...futureSlots(wanted - slots.length, seedFrom(ad.id), now, slots));
    slots.sort();

    // An ad that is booked with an old-style slot keeps its booking, moved to the earliest slot.
    const claimedSlot = ad.status === "CLAIMED" ? (bookedSlot ?? slots[0]) : ad.claimedSlot && slots.includes(ad.claimedSlot) ? ad.claimedSlot : null;

    const next = JSON.stringify(slots);
    if (next !== ad.timeSlots || claimedSlot !== ad.claimedSlot) {
      await db.ad.update({ where: { id: ad.id }, data: { timeSlots: next, claimedSlot } });
      changed++;
    }
    histogram[slots.length] = (histogram[slots.length] ?? 0) + 1;
  }
  console.log(`${ads.length} ads checked, ${changed} updated. Ads by number of time slots:`, histogram);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
