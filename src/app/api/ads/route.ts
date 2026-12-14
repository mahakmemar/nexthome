import { observeRoute } from "@/lib/observe-route";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { publicUserSelect } from "@/lib/user";
import { getSessionUser } from "@/lib/session";
import { validateOfferedSlots } from "@/lib/slots";
import { validatePhotoUrls } from "@/lib/uploads";
import { currentTime } from "@/lib/now";
import { adPriceSchema } from "@/lib/validation";
import { z } from "zod";
import { adForViewer } from "@/lib/pickup-privacy";

async function handleGET(request?: Request) {
  const viewer = request ? await getSessionUser() : null;
  const ads = await db.ad.findMany({
    where: { isPaused: false },
    orderBy: { createdAt: "desc" },
    include: { poster: { select: publicUserSelect }, claimedBy: { select: publicUserSelect } },
  });
  return NextResponse.json(ads.map(ad => adForViewer(ad, viewer?.id ?? null)), { headers: { "Cache-Control": "private, no-store" } });
}

// A coordinate is stored only if it is a real number in range.
function toCoordinate(value: unknown, limit: number) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit
    ? value
    : null;
}

async function handlePOST(req: NextRequest) {
  // Only people with an account can post, so every ad has a real owner who can rate the buyer.
  const poster = await getSessionUser();
  if (!poster) {
    return NextResponse.json(
      { error: "Log in or sign up to post an item", code: "AUTH_REQUIRED" },
      { status: 401 },
    );
  }

  const body = await req.json();
  const area = z.string().trim().max(120, "Keep the public area under 120 characters").nullish().safeParse(body.publicArea);
  if (!area.success) return NextResponse.json({ error: "Enter a neighborhood or city for the public area" }, { status: 400 });

  // At least one valid dated time slot, with the shared limit checked server-side.
  // so the limit can't be bypassed by calling the API directly.
  const slots = validateOfferedSlots(body.timeSlots);
  if (!slots.ok) {
    return NextResponse.json({ error: slots.error, passedSlots: slots.passed }, { status: 400 });
  }

  // 1 to 5 photos, and only ones uploaded through /api/uploads (never another site's URL).
  const photos = await validatePhotoUrls(body.photos);
  if (!photos.ok) {
    return NextResponse.json({ error: photos.error }, { status: 400 });
  }

  const payment = adPriceSchema.safeParse({ price: body.price, priceMode: body.priceMode });
  if (!payment.success) {
    return NextResponse.json({ error: payment.error.issues[0]?.message ?? "Check the price and try again" }, { status: 400 });
  }
  const price = payment.data.priceMode === "pay" ? -payment.data.price : payment.data.price;

  const ad = await db.ad.create({
    data: {
      title: body.title,
      description: body.description,
      category: body.category,
      subCategory: body.subCategory ?? null,
      size: body.size,
      photos: JSON.stringify(photos.photos),
      address: body.address,
      publicArea: area.data || null,
      latitude: toCoordinate(body.latitude, 90),
      longitude: toCoordinate(body.longitude, 180),
      placement: body.placement ?? null,
      floor: body.floor ?? null,
      doorCode: body.doorCode ?? null,
      fitsInElevator: Boolean(body.fitsInElevator),
      canHelpCarry: Boolean(body.canHelpCarry),
      timeSlots: JSON.stringify(slots.slots),
      price,
      // There is no service fee. The columns stay, so the total is simply the price.
      serviceFee: 0,
      total: price,
      posterId: poster.id,
      createdAt: currentTime(),
    },
  });

  return NextResponse.json(adForViewer(ad, poster.id), { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export const GET = observeRoute("ads.list", "/api/ads", handleGET);

export const POST = observeRoute("ad.publish", "/api/ads", handlePOST);
