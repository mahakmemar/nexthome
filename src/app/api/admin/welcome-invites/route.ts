import { welcomeShareToken } from "@/lib/welcome-share-links";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { welcomeCreateSchema } from "@/lib/welcome-schema";
import { createWelcomeInvite } from "@/lib/welcome-invites";
import { welcomeFailure, welcomeRequestAllowed } from "@/lib/welcome-request";
import { observeRoute } from "@/lib/observe-route";
import { appUrl } from "@/lib/oauth";

async function handlePOST(req: Request) {
  if (!welcomeRequestAllowed(req)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const admin = await getSessionUser();
  if (!admin?.isAdmin) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (body?.action === "link" && typeof body.id === "string") {
    try {
      const token = await welcomeShareToken(body.id);
      return NextResponse.json({ url: `${appUrl()}/welcome#${token}` }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) { return welcomeFailure(error); }
  }
  if (body?.action === "revoke" && typeof body.id === "string") {
    await db.welcomeInvite.updateMany({ where: { id: body.id, redeemedAt: null }, data: { revokedAt: currentTime() } });
    return NextResponse.json({ revoked: true });
  }
  const parsed = welcomeCreateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the seller's name, email and every ad's photos, title, price and pickup location." }, { status: 400 });
  try {
    const invite = await createWelcomeInvite(parsed.data, admin.id);
    return NextResponse.json({ id: invite.id, url: `${appUrl()}/welcome#${invite.token}`, expiresAt: invite.expiresAt }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return welcomeFailure(error); }
}
export const POST = observeRoute("admin.welcome.create", "/api/admin/welcome-invites", handlePOST);
