import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { getRules, type Rules } from "@/lib/rules";
import { parseDatedSlot, zonedTime } from "@/lib/slots";
import { observeOperation } from "@/lib/observe-operation";
import { recordWaitlistAvailability, scheduleWaitlistPush } from "@/lib/waitlist";

// A booking the poster never confirmed is released automatically once the pick-up time has
// passed. The item goes back up for others, and the buyer gets a no-show recorded by the system
// (the poster can correct it for a while: "they actually came").
//
//   dated slot, buyer never said "I'm on the way" -> release when the slot ENDS
//   dated slot, buyer said "I'm on the way"       -> release 1 hour after the slot ends
//   old booking with no dated slot                 -> release 72 hours after booking
// All of the timings live in src/lib/rules.ts, where simulate mode can override them.

type Booking = { claimedAt: Date | null; claimedSlot: string | null; onTheWayAt?: Date | null };

/** When this booking becomes due for release, or null if it never does. */
export function releaseDueAt(booking: Booking, rules: Rules): Date | null {
  const dated = booking.claimedSlot ? parseDatedSlot(booking.claimedSlot) : null;
  if (dated) {
    // A slot ending at 00 ends at midnight: hour 24 rolls over to the next day.
    const end = zonedTime(dated.y, dated.mo, dated.d, dated.startHour + 1);
    const grace = booking.onTheWayAt ? rules.releaseOnTheWayAfterSlotEndsMs : rules.releaseAfterSlotEndsMs;
    return new Date(end.getTime() + grace);
  }
  if (!booking.claimedAt) return null;
  return new Date(booking.claimedAt.getTime() + rules.releaseUndatedAfterMs);
}

/**
 * Release every booking whose time is up. Safe to run as often as you like, from several places
 * at once: each release only happens if the ad is still booked by the same person, and it is
 * decided in one database transaction together with the no-show record.
 */
export async function releaseMissedPickups(now: Date = currentTime()) {
  const rules = getRules();
  const booked = await db.ad.findMany({
    where: { status: "CLAIMED", claimedById: { not: null } },
    select: { id: true, posterId: true, claimedById: true, claimedAt: true, claimedSlot: true, onTheWayAt: true },
  });

  const released: string[] = [];
  for (const ad of booked) {
    const due = releaseDueAt(ad, rules);
    if (!due || due.getTime() > now.getTime() || !ad.claimedById) continue;
    const buyerId = ad.claimedById;

    await observeOperation("booking.auto_release", { "ad.id": ad.id, "affected.user.id": buyerId }, async span => db.$transaction(async (tx) => {
      const changed = await tx.ad.updateMany({
        // Still booked by the same person, and not rated or cancelled in the meantime.
        where: { id: ad.id, status: "CLAIMED", claimedById: buyerId },
        data: { status: "ACTIVE", claimedById: null, claimedAt: null, claimedSlot: null, onTheWayAt: null },
      });
      if (changed.count === 0) { span.setAttribute("app.outcome", "already_changed"); return; }
      await tx.rating.create({
        data: {
          adId: ad.id,
          raterId: ad.posterId,
          ratedUserId: buyerId,
          outcome: "NO_SHOW",
          source: "SYSTEM",
          createdAt: now,
        },
      });
      released.push(ad.id);
      await recordWaitlistAvailability(tx, ad.id);
      span.setAttributes({ "app.outcome": "success", "app.result_count": 1 });
    }));
  }
  scheduleWaitlistPush(released);
  return { released };
}
