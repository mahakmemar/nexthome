import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { currentTime } from "@/lib/now";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in or sign up to receive availability alerts", code: "AUTH_REQUIRED" }, { status: 401 });
  if (request.headers.get("origin") !== new URL(process.env.APP_URL || request.url).origin) return new Response(null, { status: 403 });
  const { id } = await params;
  const result = await db.$transaction(async tx => {
    const ad = await tx.ad.findUnique({ where: { id } });
    if (!ad || ad.isPaused) return { error: "Not found", status: 404 };
    if (ad.posterId === user.id) return { error: "This is your ad", status: 403 };
    if (ad.claimedById === user.id) return { error: "You already have this booking", status: 409 };
    if (ad.status !== "CLAIMED") return { error: "This ad is no longer booked. Refresh the page to check availability.", status: 409 };
    const entry = await tx.adWaitlist.findUnique({ where: { adId_userId: { adId: id, userId: user.id } } });
    if (!entry || entry.availableAt) await tx.adWaitlist.upsert({
      where: { adId_userId: { adId: id, userId: user.id } },
      create: { adId: id, userId: user.id, createdAt: currentTime() },
      update: { availableAt: null, pushSentAt: null, createdAt: currentTime() },
    });
    return { joined: true };
  });
  return "error" in result ? NextResponse.json({ error: result.error }, { status: result.status }) : NextResponse.json(result);
}

async function handleDELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in to manage availability alerts" }, { status: 401 });
  if (request.headers.get("origin") !== new URL(process.env.APP_URL || request.url).origin) return new Response(null, { status: 403 });
  const { id } = await params;
  await db.adWaitlist.deleteMany({ where: { adId: id, userId: user.id } });
  return new Response(null, { status: 204 });
}

export const POST = observeRoute("waitlist.join", "/api/ads/[id]/waitlist", handlePOST);
export const DELETE = observeRoute("waitlist.leave", "/api/ads/[id]/waitlist", handleDELETE);
