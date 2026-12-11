import { observeRoute } from "@/lib/observe-route";
import { publicUserSelect } from "@/lib/user";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { validateOfferedSlots } from "@/lib/slots";

async function handleGET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const ad = await db.ad.findUnique({
    where: { id },
    include: { poster: { select: publicUserSelect }, claimedBy: { select: publicUserSelect } },
  });
  if (!ad) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(ad);
}

export const GET = observeRoute("ad.view", "/api/ads/[id]", handleGET);

async function handlePATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in to edit pick-up times", code: "AUTH_REQUIRED" }, { status: 401 });
  const { id } = await params;
  const ad = await db.ad.findUnique({ where: { id } });
  if (!ad) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ad.posterId !== user.id) {
    return NextResponse.json({ error: "Only the seller can edit these pick-up times" }, { status: 403 });
  }
  if (ad.status !== "ACTIVE") {
    return NextResponse.json({ error: "Pick-up times can only be edited while the item is available. An existing booking keeps its agreed time." }, { status: 409 });
  }
  const body = await req.json().catch(() => null);
  const slots = validateOfferedSlots(body?.timeSlots);
  if (!slots.ok) {
    return NextResponse.json({ error: slots.error, passedSlots: slots.passed }, { status: 400 });
  }
  // Changing times and booking an item must not overwrite one another.
  const updated = await db.ad.updateMany({
    where: { id, posterId: user.id, status: "ACTIVE", timeSlots: ad.timeSlots },
    data: { timeSlots: JSON.stringify(slots.slots) },
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "This item changed while you were editing. Refresh the page before trying again." }, { status: 409 });
  }
  return NextResponse.json({ timeSlots: slots.slots });
}

export const PATCH = observeRoute("ad.update_times", "/api/ads/[id]", handlePATCH);
