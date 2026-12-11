import { observeRoute } from "@/lib/observe-route";
import { publicUserSelect } from "@/lib/user";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { isSlotInPast, parseSlots, validateOfferedSlots } from "@/lib/slots";
import { validateAdEdit } from "@/lib/ad-edit";
import { recordWaitlistAvailability, scheduleWaitlistPush } from "@/lib/waitlist";
import { adForViewer } from "@/lib/pickup-privacy";

async function handleGET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const viewer = await getSessionUser();
  const ad = await db.ad.findUnique({
    where: { id },
    include: { poster: { select: publicUserSelect }, claimedBy: { select: publicUserSelect } },
  });
  if (!ad || ad.isPaused && ad.posterId !== viewer?.id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(adForViewer(ad, viewer?.id ?? null), { headers: { "Cache-Control": "private, no-store" } });
}

export const GET = observeRoute("ad.view", "/api/ads/[id]", handleGET);

async function handlePATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in to manage your ad", code: "AUTH_REQUIRED" }, { status: 401 });
  const { id } = await params;
  const ad = await db.ad.findUnique({ where: { id } });
  if (!ad) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ad.posterId !== user.id) {
    return NextResponse.json({ error: "Only the seller can manage this ad" }, { status: 403 });
  }
  if (ad.status !== "ACTIVE") {
    return NextResponse.json({ error: "This ad is booked or completed. You can edit or pause an available ad, or relist a completed ad. An existing booking keeps its agreed details." }, { status: 409 });
  }
  const body = await req.json().catch(() => null);
  if (body?.expectedVersion !== undefined && body.expectedVersion !== ad.contentVersion) {
    return NextResponse.json({ error: "This ad changed. Refresh the page before saving so you don't overwrite newer changes." }, { status: 409 });
  }
  if (body?.action === "edit" || body?.action === "pause" || body?.action === "resume") {
    if (!Number.isInteger(body.expectedVersion) || body.expectedVersion !== ad.contentVersion) {
      return NextResponse.json({ error: "This ad changed. Refresh the page before saving so you don't overwrite newer changes." }, { status: 409 });
    }
    let data: { isPaused?: boolean; timeSlots?: string; title?: string; description?: string; publicArea?: string | null; photos?: string; price?: number; serviceFee?: number; total?: number };
    let notice: string | undefined;
    if (body.action === "edit") {
      const result = await validateAdEdit(body);
      if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
      data = result.data;
    } else if (body.action === "pause") {
      data = { isPaused: true };
    } else {
      const previous = parseSlots(ad.timeSlots);
      const remaining = previous.filter(slot => !isSlotInPast(slot));
      if (remaining.length > 0) {
        const slots = validateOfferedSlots(remaining);
        if (!slots.ok) return NextResponse.json({ error: slots.error }, { status: 400 });
      }
      data = { isPaused: false, timeSlots: JSON.stringify(remaining) };
      notice = remaining.length === 0
        ? "Your ad is visible again. Add new pick-up times so buyers can book it. Expired times have been removed."
        : remaining.length < previous.length ? "Your ad is visible again. Expired pick-up times were removed; your remaining times are still selected." : undefined;
    }
    const updated = await db.$transaction(async tx => {
      const changed = await tx.ad.updateMany({
        where: { id, posterId: user.id, status: "ACTIVE", contentVersion: body.expectedVersion },
        data: { ...data, contentVersion: { increment: 1 } },
      });
      if (changed.count) await recordWaitlistAvailability(tx, id);
      return changed;
    });
    if (!updated.count) return NextResponse.json({ error: "This ad was booked or changed while you were editing. Refresh the page before trying again." }, { status: 409 });
    scheduleWaitlistPush([id]);
    return NextResponse.json({ id, notice });
  }
  if (body?.action !== undefined) return NextResponse.json({ error: "Choose a valid ad action" }, { status: 400 });
  const slots = validateOfferedSlots(body?.timeSlots);
  if (!slots.ok) {
    return NextResponse.json({ error: slots.error, passedSlots: slots.passed }, { status: 400 });
  }
  // Changing times and booking an item must not overwrite one another.
  const updated = await db.$transaction(async tx => {
    const changed = await tx.ad.updateMany({
      where: { id, posterId: user.id, status: "ACTIVE", contentVersion: ad.contentVersion },
      data: { timeSlots: JSON.stringify(slots.slots), contentVersion: { increment: 1 } },
    });
    if (changed.count) await recordWaitlistAvailability(tx, id);
    return changed;
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "This item changed while you were editing. Refresh the page before trying again." }, { status: 409 });
  }
  scheduleWaitlistPush([id]);
  return NextResponse.json({ timeSlots: slots.slots });
}

export const PATCH = observeRoute("ad.update", "/api/ads/[id]", handlePATCH);
