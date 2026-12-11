import { z } from "zod";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { validateAdEdit } from "@/lib/ad-edit";
import { currentTime } from "@/lib/now";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in to relist your ad" }, { status: 401 });
  const { id } = await params;
  const source = await db.ad.findUnique({ where: { id } });
  if (!source) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (source.posterId !== user.id) return NextResponse.json({ error: "Only the seller can relist this ad" }, { status: 403 });
  if (source.status !== "COMPLETED") return NextResponse.json({ error: "Only completed ads can be relisted. Edit or resume your existing ad instead." }, { status: 409 });
  const body = await request.json().catch(() => null);
  const key = z.uuid().safeParse(body?.requestId);
  if (!key.success) return NextResponse.json({ error: "Refresh this page and try again" }, { status: 400 });
  // One new ID per form makes retries safe without changing the completed booking.
  const existing = await db.ad.findUnique({ where: { id: key.data } });
  if (existing) return existing.posterId === user.id
    ? NextResponse.json({ id: existing.id })
    : NextResponse.json({ error: "Refresh this page and try again" }, { status: 409 });
  const result = await validateAdEdit(body);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  if (result.expectedVersion !== source.contentVersion) return NextResponse.json({ error: "The original ad changed. Refresh this page before relisting." }, { status: 409 });
  try {
    const ad = await db.ad.create({ data: {
      id: key.data, publicArea: source.publicArea, ...result.data, posterId: user.id, createdAt: currentTime(),
      category: source.category, subCategory: source.subCategory, size: source.size,
      address: source.address, latitude: source.latitude, longitude: source.longitude,
      placement: source.placement, floor: source.floor, doorCode: source.doorCode,
      fitsInElevator: source.fitsInElevator, canHelpCarry: source.canHelpCarry,
    } });
    return NextResponse.json({ id: ad.id }, { status: 201 });
  } catch (error) {
    const retry = await db.ad.findUnique({ where: { id: key.data }, select: { id: true, posterId: true } });
    if (retry?.posterId === user.id) return NextResponse.json({ id: retry.id });
    throw error;
  }
}

export const POST = observeRoute("ad.relist", "/api/ads/[id]/relist", handlePOST);
