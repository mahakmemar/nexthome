import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { appUrl } from "@/lib/oauth";
import { marketplaceExport } from "@/lib/marketplace-export";
import { observeRoute } from "@/lib/observe-route";

async function handleGET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in first" }, { status: 401 });
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return NextResponse.json({ error: "Listing unavailable" }, { status: 404 });
  const ad = await db.ad.findFirst({ where: { id, posterId: user.id, isPaused: false }, select: { id: true, title: true, description: true, price: true, photos: true, publicArea: true } });
  if (!ad) return NextResponse.json({ error: "Listing unavailable" }, { status: 404 });
  return NextResponse.json(marketplaceExport(ad, appUrl()), { headers: { "Cache-Control": "private, no-store" } });
}
export const GET = observeRoute("marketplace.prepare", "/api/ads/[id]/marketplace", handleGET);
