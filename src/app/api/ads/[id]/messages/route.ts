import { observeRoute } from "@/lib/observe-route";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { getAccountThreadAccess, getThread, getThreadAccess } from "@/lib/messages";
import { messageSchema } from "@/lib/message-rules";
import { currentTime } from "@/lib/now";
import { after } from "next/server";
import { notifyUser } from "@/lib/push";

// Messages between the poster of an ad and the buyer who booked it.

async function access(req: Request, params: Promise<{ id: string }>) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Log in first", code: "AUTH_REQUIRED" }, { status: 401 }) };
  }
  const buyerId = new URL(req.url).searchParams.get("buyer");
  const thread = buyerId !== null
    ? await getAccountThreadAccess(id, buyerId, user.id)
    : await getThreadAccess(id, user.id);
  if (!thread) {
    return {
      error: NextResponse.json(
        { error: "You can only message about an ad that is booked, and only if it is yours or you booked it.", code: "NOT_ALLOWED" },
        { status: 403 },
      ),
    };
  }
  return { user, thread };
}

async function handleGET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await access(req, params);
  if (result.error) return result.error;
  const { user, thread } = result;
  return NextResponse.json({ canSend: thread.canSend, messages: await getThread(thread, user.id) });
}

async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const result = await access(req, params);
  if (result.error) return result.error;
  const { user, thread } = result;

  if (!thread.canSend) {
    return NextResponse.json({ error: "This conversation is closed.", code: "CLOSED" }, { status: 409 });
  }
  const parsed = messageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Write a message first" }, { status: 400 });
  }

  const message = await db.message.create({
    data: {
      adId: thread.adId,
      buyerId: thread.buyerId,
      senderId: user.id,
      body: parsed.data.body,
      createdAt: currentTime(),
    },
  });
  after(async () => {
    const ad = await db.ad.findUnique({ where: { id: thread.adId } });
    if (!ad || ad.claimedById !== thread.buyerId) return;
    const recipient = thread.role === "poster" ? thread.buyerId : ad.posterId;
    await notifyUser(recipient, { title: "New SwapCommunity message", body: "You have a new message about a pick-up. Open the app to read it.", url: `/ads/${thread.adId}`, tag: `message-${message.id}` });
  });
  return NextResponse.json({ canSend: thread.canSend, messages: await getThread(thread, user.id) }, { status: 201 });
}

export const GET = observeRoute("messages.read", "/api/ads/[id]/messages", handleGET);

export const POST = observeRoute("message.send", "/api/ads/[id]/messages", handlePOST);
