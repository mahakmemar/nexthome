import { observeRoute } from "@/lib/observe-route";
import { NextResponse } from "next/server";
import { endSession } from "@/lib/session";

async function handlePOST() {
  await endSession();
  return NextResponse.json({ ok: true });
}

export const POST = observeRoute("auth.logout", "/api/auth/logout", handlePOST);
