import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appUrl, authorizeUrl, isProvider, newState, newVerifier, providerConfig } from "@/lib/oauth";
import { getSessionUser, signPayload } from "@/lib/session";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  if (req.headers.get("origin") !== new URL(appUrl()).origin) return new Response("Invalid request", { status: 403 });
  const { provider } = await params;
  if (!isProvider(provider)) return new Response("Not found", { status: 404 });
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/welcome", appUrl()), 303);
  const config = providerConfig(provider);
  if (!config) return NextResponse.redirect(new URL("/welcome?connectionError=unavailable", appUrl()), 303);
  const state = newState();
  const verifier = config.pkce ? newVerifier() : undefined;
  (await cookies()).set("oauth_state", signPayload({ provider, state, verifier, next: "/welcome", linkUserId: user.id }, 600_000), {
    httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.SIMULATE !== "1", sameSite: "lax", path: "/api/auth", maxAge: 600,
  });
  return NextResponse.redirect(authorizeUrl(provider, config, state, verifier), 303);
}
export const POST = observeRoute("auth.oauth.connect", "/api/auth/[provider]/connect", handlePOST);
