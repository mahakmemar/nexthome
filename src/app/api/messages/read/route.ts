import { NextResponse } from "next/server";
import { z } from "zod";
import { appUrl } from "@/lib/oauth";
import { getSessionUser } from "@/lib/session";
import { markMessagesRead } from "@/lib/messages";
import { observeRoute } from "@/lib/observe-route";
const input = z.object({ adId: z.string().min(1).max(128), buyerId: z.string().min(1).max(128).optional(), ids: z.array(z.string().min(1).max(128)).min(1).max(500) });
async function handlePOST(req: Request) {
  if (req.headers.get("origin") !== new URL(appUrl()).origin || req.headers.get("content-type")?.split(";")[0].trim() !== "application/json" || req.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Log in first" }, { status: 401 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid messages" }, { status: 400 });
  const result = await markMessagesRead(parsed.data.adId, parsed.data.buyerId, user.id, parsed.data.ids);
  if (!result) return NextResponse.json({ error: "Conversation not found" }, { status: 403 });
  return NextResponse.json({ updated: result.count }, { headers: { "Cache-Control": "private, no-store" } });
}
export const POST = observeRoute("messages.read", "/api/messages/read", handlePOST);
