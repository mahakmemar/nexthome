import { appUrl } from "@/lib/oauth";
import { NextResponse } from "next/server";
import { WelcomeError } from "@/lib/welcome-invites";

export function welcomeRequestAllowed(req: Request) {
  return req.headers.get("origin") === new URL(appUrl()).origin &&
    req.headers.get("content-type")?.split(";")[0].trim() === "application/json";
}
export function welcomeFailure(error: unknown) {
  if (error instanceof WelcomeError) return NextResponse.json({ error: error.message }, { status: error.status });
  // Never echo input, database errors, emails or invitation credentials.
  return NextResponse.json({ error: "We couldn't complete this request. Please try again." }, { status: 500 });
}
