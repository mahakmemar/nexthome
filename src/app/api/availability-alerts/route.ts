import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { hasAvailableTimes } from "@/lib/waitlist";
import { observeRoute } from "@/lib/observe-route";

async function handleGET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in to see your alerts" }, { status: 401 });
  const entries = await db.adWaitlist.findMany({
    where: { userId: user.id, availableAt: { not: null }, ad: { status: "ACTIVE", isPaused: false } },
    orderBy: { availableAt: "desc" }, take: 50,
    select: { adId: true, availableAt: true, ad: { select: { title: true, timeSlots: true } } },
  });
  return NextResponse.json(entries.filter(entry => hasAvailableTimes(entry.ad.timeSlots)).slice(0, 10).map(entry => ({ adId: entry.adId, title: entry.ad.title })), { headers: { "Cache-Control": "private, no-store" } });
}
export const GET = observeRoute("waitlist.alerts", "/api/availability-alerts", handleGET);
