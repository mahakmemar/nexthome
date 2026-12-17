import { NextResponse } from "next/server";
import { getSessionUser, startSession } from "@/lib/session";
import { welcomePublishSchema } from "@/lib/welcome-schema";
import { publishWelcomeInvite } from "@/lib/welcome-invites";
import { welcomeFailure, welcomeRequestAllowed } from "@/lib/welcome-request";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: Request) {
  if (!welcomeRequestAllowed(req)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const parsed = welcomePublishSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Review the ads, select pickup times and confirm before publishing." }, { status: 400 });
  try {
    const user = await getSessionUser();
    const result = await publishWelcomeInvite(parsed.data, user ?? undefined);
    if (user?.id !== result.userId) await startSession(result.userId, "email_signup");
    return NextResponse.json({ ads: result.ads }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return welcomeFailure(error); }
}
export const POST = observeRoute("welcome.publish", "/api/welcome/publish", handlePOST);
