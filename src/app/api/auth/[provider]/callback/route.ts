import { observeRoute } from "@/lib/observe-route";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appUrl, exchangeCode, fetchProfile, isProvider } from "@/lib/oauth";
import { connectProviderToUser, signInWithProvider } from "@/lib/oauth-users";
import { safeNext } from "@/lib/redirect";
import { getSessionUser, readPayload, startSession } from "@/lib/session";

type Handshake = { provider: string; state: string; verifier?: string; next: string; pickupJourney?: string; linkUserId?: string };

// Step 2: Google/Facebook sends the person back here with a one-time `code`.
async function handleGET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!isProvider(provider)) return new Response("Not found", { status: 404 });

  let returnTo = "/";
  let linking = false;
  const fail = (code: string) => NextResponse.redirect(new URL(linking ? "/welcome?connectionError=failed" : returnTo === "/welcome" ? `/welcome?authError=${code}` : `/login?${new URLSearchParams({ error: code, next: returnTo })}`, appUrl()));

  // The handshake cookie works once: read it, then delete it, whatever happens next.
  const store = await cookies();
  const raw = store.get("oauth_state")?.value;
  store.delete({ name: "oauth_state", path: "/api/auth" });

  const handshake = raw ? readPayload<Handshake>(raw) : null;
  if (handshake?.provider === provider) returnTo = safeNext(handshake.next);
  linking = Boolean(handshake?.linkUserId);
  const query = req.nextUrl.searchParams;
  if (query.get("error")) return fail(query.get("error") === "access_denied" ? "denied" : "failed");
  const code = query.get("code");
  const state = query.get("state");
  if (!handshake || handshake.provider !== provider || !code || !state) return fail("failed");

  // Proves this callback belongs to a sign-in that THIS browser started.
  const expected = Buffer.from(handshake.state);
  const given = Buffer.from(state);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return fail("failed");

  const accessToken = await exchangeCode(provider, code, handshake.verifier);
  if (!accessToken) return fail("failed");

  const profile = await fetchProfile(provider, accessToken);
  if (!profile) return fail("failed");

  if (handshake.linkUserId) {
    const current = await getSessionUser();
    if (!current || current.id !== handshake.linkUserId) return fail("failed");
    const linked = await connectProviderToUser(current.id, provider, profile);
    if ("error" in linked) return fail(linked.error);
    return NextResponse.redirect(new URL(`/welcome?connected=${provider}`, appUrl()));
  }
  const result = await signInWithProvider(provider, profile);
  if ("error" in result) return fail(result.error);

  await startSession(result.user.id, provider, handshake.pickupJourney);
  return NextResponse.redirect(new URL(handshake.next === "/welcome" ? "/welcome?welcomeSignedIn=1" : safeNext(handshake.next), appUrl()));
}

export const GET = observeRoute("auth.oauth.callback", "/api/auth/[provider]/callback", handleGET);
