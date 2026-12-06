import { observeRoute } from "@/lib/observe-route";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { currentTime } from "@/lib/now";
import { getRules } from "@/lib/rules";
import { canSayOnTheWay } from "@/lib/slots";

// The buyer tells the seller "I'm on the way". Allowed from 1 hour before a dated slot until it
// ends (any time for an old booking with no dated slot). Saying it again is harmless.
async function handlePOST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Log in first", code: "AUTH_REQUIRED" }, { status: 401 });
  }
  const ad = await db.ad.findUnique({ where: { id } });
  if (!ad) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ad.status !== "CLAIMED" || ad.claimedById !== user.id) {
    return NextResponse.json({ error: "Only the person who booked this can say they're on the way" }, { status: 403 });
  }
  if (ad.onTheWayAt) return NextResponse.json({ ok: true, onTheWayAt: ad.onTheWayAt });

  const now = currentTime();
  if (!canSayOnTheWay(ad.claimedSlot, getRules().remindBuyerBeforeSlotMs, now)) {
    return NextResponse.json(
      { error: "You can say you're on the way from 1 hour before the booked time until it ends" },
      { status: 409 },
    );
  }
  const changed = await db.ad.updateMany({
    where: { id, status: "CLAIMED", claimedById: user.id, onTheWayAt: null },
    data: { onTheWayAt: now },
  });
  if (changed.count === 0) {
    return NextResponse.json({ error: "This booking has already changed" }, { status: 409 });
  }
  return NextResponse.json({ ok: true, onTheWayAt: now });
}

export const POST = observeRoute("booking.on_the_way", "/api/ads/[id]/on-the-way", handlePOST);
