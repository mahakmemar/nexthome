import { after } from "next/server";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { isSlotInPast, parseSlots } from "@/lib/slots";
import { notifyUser } from "@/lib/push";

export function hasAvailableTimes(timeSlots: string) {
  return parseSlots(timeSlots).some(slot => !isSlotInPast(slot));
}

/** Call inside the transaction that makes an ad available. No alert for an unbookable ad. */
export async function recordWaitlistAvailability(tx: Pick<typeof db, "ad" | "adWaitlist">, adId: string) {
  const ad = await tx.ad.findUnique({ where: { id: adId }, select: { status: true, isPaused: true, timeSlots: true, posterId: true } });
  if (!ad || ad.status !== "ACTIVE" || ad.isPaused || !hasAvailableTimes(ad.timeSlots)) return;
  await tx.adWaitlist.updateMany({ where: { adId, availableAt: null, userId: { not: ad.posterId } }, data: { availableAt: currentTime(), pushSentAt: null } });
}

export async function deliverWaitlistPush(adIds: string[]) {
  const entries = await db.adWaitlist.findMany({
    where: { adId: { in: adIds }, availableAt: { not: null }, pushSentAt: null, ad: { status: "ACTIVE", isPaused: false } },
    select: { id: true, adId: true, userId: true, availableAt: true, ad: { select: { timeSlots: true } } },
  });
  // A stored in-app alert survives even if a browser has no push permission or device.
  for (let start = 0; start < entries.length; start += 10) await Promise.all(entries.slice(start, start + 10).map(async entry => {
    if (!hasAvailableTimes(entry.ad.timeSlots)) return;
    const claimed = await db.adWaitlist.updateMany({ where: { id: entry.id, availableAt: entry.availableAt, pushSentAt: null }, data: { pushSentAt: currentTime() } });
    if (claimed.count) await notifyUser(entry.userId, { title: "An item is available again", body: "An item you asked about can be booked again. Open SwapCommunity to choose a pick-up time.", url: `/ads/${entry.adId}`, tag: `availability-${entry.adId}` });
  }));
}

export function scheduleWaitlistPush(adIds: string[]) {
  if (adIds.length) after(() => deliverWaitlistPush(adIds));
}
