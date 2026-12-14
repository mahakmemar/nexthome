import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { recordPickupStage } from "@/lib/pickup-funnel";
import { clientKey, tooMany } from "@/lib/rate-limit";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(request: Request) {
  const expected = new URL(process.env.APP_URL || request.url).origin;
  if (request.headers.get("origin") !== expected) return new Response(null, { status: 403 });
  if (tooMany(`pickup-funnel:${clientKey(request)}`, 300, 60_000)) return new Response(null, { status: 429 });
  if (Number(request.headers.get("content-length")) > 4096) return new Response(null, { status: 413 });
  const text = await request.text();
  if (text.length > 4096) return new Response(null, { status: 413 });
  let body;
  try { body = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  if (typeof body?.token !== "string" || !["pickup_clicked", "sign_in_opened", "email_left"].includes(body.stage)) return new Response(null, { status: 400 });
  const visitor = (await cookies()).get("ad_visitor")?.value;
  if (!visitor) return new Response(null, { status: 400 });
  const user = await getSessionUser();
  const recorded = await recordPickupStage({ token: body.token, visitor, stage: body.stage, userId: user?.id });
  return recorded ? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "Invalid pickup journey" }, { status: 400 });
}
export const POST = observeRoute("pickup.funnel", "/api/pickup-funnel", handlePOST);
