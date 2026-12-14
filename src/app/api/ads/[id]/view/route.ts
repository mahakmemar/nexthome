import { beginPickupJourney } from "@/lib/pickup-funnel";
import { createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { currentTime } from "@/lib/now";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const expected = new URL(process.env.APP_URL || request.url).origin;
  if (request.headers.get("origin") !== expected) return new Response(null, { status: 403 });
  if (tooMany(`ad-view:${clientKey(request)}`, 120, 60000)) return new Response(null, { status: 429 });
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) return new Response(null, { status: 503 });
  const { id } = await params;
  const ad = await db.ad.findUnique({ where: { id }, select: { posterId: true, isPaused: true } });
  if (!ad) return new Response(null, { status: 404 });
  const user = await getSessionUser();
  if (ad.isPaused && user?.id !== ad.posterId) return new Response(null, { status: 404 });
  if (user?.id === ad.posterId) return new Response(null, { status: 204 });
  const store = await cookies();
  let visitor = store.get("ad_visitor")?.value;
  if (!visitor || !/^[0-9a-f-]{36}$/.test(visitor)) visitor = randomUUID();
  store.set("ad_visitor", visitor, {
    httpOnly: true, sameSite: "lax", path: "/",
    secure: process.env.NODE_ENV === "production" && process.env.SIMULATE !== "1",
    maxAge: 60 * 60 * 24 * 365,
  });
  const visitorKey = createHmac("sha256", secret).update(user ? `user:${user.id}` : `browser:${visitor}`).digest("hex");
  const now = currentTime();
  await db.adView.upsert({
    where: user ? { adId_userId: { adId: id, userId: user.id } } : { adId_visitorKey: { adId: id, visitorKey } },
    create: { adId: id, visitorKey, userId: user?.id ?? null, firstSeenAt: now, lastSeenAt: now },
    // Guest views are unique per ad/browser, including refreshes and other tabs.
    update: { views: user ? { increment: 1 } : 1, lastSeenAt: now },
  });
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  try {
    const body = Number(request.headers.get("content-length")) > 1024 ? null : await request.json().catch(() => null);
    if (typeof body?.journeyId === "string") {
      const journey = await beginPickupJourney({ adId: id, visitor, clientId: body.journeyId, userId: user?.id });
      if (journey) {
        headers["x-swap-pickup-journey"] = journey.token;
        headers["x-swap-pickup-client"] = journey.clientId;
      }
    }
  } catch { /* Analytics must not interrupt an ad visit. */ }
  return new Response(null, { status: 204, headers });
}

export const POST = observeRoute("ad.view", "/api/ads/[id]/view", handlePOST);
