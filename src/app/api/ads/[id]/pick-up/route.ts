import { trackPickupFromRequest } from "@/lib/pickup-funnel-request";
import { observeRoute } from "@/lib/observe-route";
import { publicUserSelect } from "@/lib/user";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { isSlotInPast, parseSlots, slotLabel } from "@/lib/slots";
import { bookingLimitMessage } from "@/lib/bookings";
import { currentTime } from "@/lib/now";
import { getRules } from "@/lib/rules";
import { after } from "next/server";
import { notifyUser } from "@/lib/push";
import { adForViewer } from "@/lib/pickup-privacy";

async function handlePOST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Log in or sign up to pick this up", code: "AUTH_REQUIRED" },
      { status: 401 },
    );
  }

  // The helper must pick exactly one of the time slots the poster offered.
  const body = await req.json().catch(() => ({}));
  const slot: unknown = body?.slot;

  const ad = await db.ad.findUnique({ where: { id } });
  if (!ad) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ad.posterId === user.id) {
    return NextResponse.json(
      { error: "You can't pick up your own item. You can edit its pick-up times instead.", code: "OWN_AD" },
      { status: 403 },
    );
  }
  // A buyer holds one time slot per item. Their other times stay unavailable until they cancel.
  if (ad.status === "CLAIMED" && ad.claimedById === user.id) {
    const when = ad.claimedSlot ? ` for ${slotLabel(ad.claimedSlot)}` : "";
    return NextResponse.json(
      { error: `You have already booked this item${when}. Cancel your spot to pick a different time.`, code: "ALREADY_BOOKED_BY_YOU" },
      { status: 409 },
    );
  }
  if (ad.status !== "ACTIVE" || ad.isPaused) {
    return NextResponse.json({ error: "Ad is no longer available" }, { status: 409 });
  }
  if ((body.expectedVersion ?? 0) !== ad.contentVersion) {
    return NextResponse.json({ error: "This ad's details or price changed. Refresh the page and review the updated ad before booking.", code: "AD_CHANGED" }, { status: 409 });
  }

  // Every ad has time slots, so a booking always names one of them.
  const offered = parseSlots(ad.timeSlots);
  if (typeof slot !== "string" || !offered.includes(slot)) {
    return NextResponse.json(
      { error: "Pick one of the available time slots" },
      { status: 400 },
    );
  }

  if (isSlotInPast(slot)) {
    return NextResponse.json({ error: "That time slot has already passed" }, { status: 400 });
  }

  // Check the limit and claim in one transaction, so two quick taps (or two tabs)
  // can't slip past the limit, and so an ad can't be booked twice.
  const result = await db.$transaction(async (tx) => {
    const booked = await tx.ad.count({ where: { status: "CLAIMED", claimedById: user.id } });
    if (booked >= getRules().maxActiveBookings) return { error: "LIMIT" as const };

    const claimed = await tx.ad.updateMany({
      // A seller may have edited the offered times since we checked this slot.
      where: { id, status: "ACTIVE", isPaused: false, contentVersion: ad.contentVersion },
      data: {
        status: "CLAIMED",
        claimedById: user.id,
        claimedAt: currentTime(),
        claimedSlot: slot,
        onTheWayAt: null,
      },
    });
    if (claimed.count === 0) return { error: "TAKEN" as const };
    await tx.adWaitlist.deleteMany({ where: { adId: id, userId: user.id } });

    const updatedAd = await tx.ad.findUnique({ where: { id }, include: { poster: { select: publicUserSelect }, claimedBy: { select: publicUserSelect } } });
    return { ad: updatedAd };
  });

  if ("error" in result) {
    return result.error === "LIMIT"
      ? NextResponse.json({ error: bookingLimitMessage(getRules().maxActiveBookings), code: "BOOKING_LIMIT" }, { status: 409 })
      : NextResponse.json({ error: "This item or its pick-up times changed. Refresh the page and choose an available time." }, { status: 409 });
  }
  const updated = result.ad;
  if (updated) after(() => notifyUser(updated.posterId, { title: "New pick-up booking", body: "Someone booked one of your items. Open SwapCommunity for the details.", url: `/ads/${updated.id}`, tag: `booking-${updated.id}` }).then(() => {}));

  if (updated) await trackPickupFromRequest("booked", { userId: user.id, adId: updated.id });
  return NextResponse.json(updated ? adForViewer(updated, user.id) : null, { headers: { "Cache-Control": "private, no-store" } });
}

export const POST = observeRoute("booking.create", "/api/ads/[id]/pick-up", handlePOST);
