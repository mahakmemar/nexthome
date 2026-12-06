import { observeRoute } from "@/lib/observe-route";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { currentTime } from "@/lib/now";

// The buyer has read the "your pick-up was released" notice and hides it. The no-show itself
// stays on their record; only the notice goes away.
async function handlePOST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Log in first", code: "AUTH_REQUIRED" }, { status: 401 });
  }
  const rating = await db.rating.findUnique({ where: { id }, select: { ratedUserId: true } });
  if (!rating || rating.ratedUserId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await db.rating.update({ where: { id }, data: { noticeDismissedAt: currentTime() } });
  return NextResponse.json({ ok: true });
}

export const POST = observeRoute("rating.dismiss", "/api/ratings/[id]/dismiss", handlePOST);
