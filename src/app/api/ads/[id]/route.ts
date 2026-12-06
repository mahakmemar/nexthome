import { observeRoute } from "@/lib/observe-route";
import { publicUserSelect } from "@/lib/user";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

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
