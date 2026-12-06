import { observeRoute } from "@/lib/observe-route";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { notifyUser, pushPublicKey } from "@/lib/push";
import { validSubscription } from "@/lib/push-validation";

async function handleGET() {
  const user = await getSessionUser();
  return NextResponse.json({ publicKey: pushPublicKey(), signedIn: !!user }, { headers: { "Cache-Control": "no-store" } });
}

async function handlePOST(req: Request) {
  const expectedOrigin = process.env.APP_URL ? new URL(process.env.APP_URL).origin : new URL(req.url).origin;
  if (req.headers.get("origin") !== expectedOrigin) return NextResponse.json({ error: "Open this page in SwapCommunity." }, { status: 403 });
  const user = await getSessionUser();
  const token = (await cookies()).get("session")?.value;
  if (!user || !token) return NextResponse.json({ error: "Log in to enable notifications." }, { status: 401 });
  const sessionHash = createHash("sha256").update(token).digest("hex");
  if (Number(req.headers.get("content-length")) > 12000) return NextResponse.json({ error: "Request too large." }, { status: 413 });
  const body = await req.json().catch(() => null);
  const endpoint = body?.subscription?.endpoint ?? body?.endpoint;
  if (typeof endpoint !== "string" || endpoint.length > 4096) return NextResponse.json({ error: "Invalid notification device." }, { status: 400 });
  const where = { endpoint, userId: user.id, sessionHash };
  if (body.action === "status") {
    return NextResponse.json({ subscribed: !!await db.pushSubscription.findFirst({ where: { ...where, expiresAt: { gt: new Date() } } }) });
  }
  if (body.action === "unsubscribe") {
    await db.pushSubscription.deleteMany({ where });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "subscribe") {
    const subscription = validSubscription(body.subscription);
    if (!subscription) return NextResponse.json({ error: "This browser returned an unsupported notification subscription." }, { status: 400 });
    if (!pushPublicKey()) return NextResponse.json({ error: "Notifications are temporarily unavailable. Please try again later." }, { status: 503 });
    const count = await db.pushSubscription.count({ where: { userId: user.id, expiresAt: { gt: new Date() }, endpoint: { not: endpoint } } });
    if (count >= 20) return NextResponse.json({ error: "Too many notification devices. Turn off notifications on another device first." }, { status: 409 });
    // A subscription endpoint identifies this browser. A fresh sign-in takes ownership;
    // the previous sign-in can no longer send to, inspect, or remove it.
    const data = { userId: user.id, sessionHash, expiresAt: new Date(JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()).exp), ...subscription.keys };
    await db.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "test") {
    const allowed = await db.pushSubscription.updateMany({ where: { ...where, expiresAt: { gt: new Date() }, OR: [{ lastTestAt: null }, { lastTestAt: { lt: new Date(Date.now() - 30000) } }] }, data: { lastTestAt: new Date() } });
    if (!allowed.count) return NextResponse.json({ error: "Enable notifications first, or wait 30 seconds before another test." }, { status: 429 });
    const sent = await notifyUser(user.id, { title: "SwapCommunity", body: "Notifications are working. New messages and bookings will appear here.", url: "/account", tag: "test" }, { endpoint, sessionHash });
    return sent ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Couldn't deliver the test. Try turning notifications off and on again." }, { status: 502 });
  }
  return NextResponse.json({ error: "Unknown notification action." }, { status: 400 });
}

export const GET = observeRoute("notifications.config", "/api/notifications", handleGET);

export const POST = observeRoute("notifications.update", "/api/notifications", handlePOST);
