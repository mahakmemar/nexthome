import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { welcomeAccessSchema, welcomeEditSchema } from "@/lib/welcome-schema";
import { readWelcomeInvite, editWelcomeDraft } from "@/lib/welcome-invites";
import { welcomeFailure, welcomeRequestAllowed } from "@/lib/welcome-request";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: Request) {
  if (!welcomeRequestAllowed(req)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const parsed = welcomeAccessSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Open the private welcome link you received." }, { status: 400 });
  try {
    const user = await getSessionUser();
    return NextResponse.json({ ...await readWelcomeInvite(parsed.data.token, parsed.data.browserSecret, user?.id, !user?.isAdmin), account: user ? { name: user.name, email: user.email } : null }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return welcomeFailure(error); }
}
export const POST = observeRoute("welcome.review", "/api/welcome", handlePOST);

async function handlePATCH(req: Request) {
  if (!welcomeRequestAllowed(req)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const parsed = welcomeEditSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the ad title, photos, location and price." }, { status: 400 });
  try { return NextResponse.json(await editWelcomeDraft(parsed.data), { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) { return welcomeFailure(error); }
}
export const PATCH = observeRoute("welcome.draft.edit", "/api/welcome", handlePATCH);
