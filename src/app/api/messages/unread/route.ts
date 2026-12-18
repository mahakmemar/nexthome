import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { unreadMessageCount } from "@/lib/messages";
import { observeRoute } from "@/lib/observe-route";

async function handleGET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in first" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  return NextResponse.json({ count: await unreadMessageCount(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
}
export const GET = observeRoute("messages.read", "/api/messages/unread", handleGET);
