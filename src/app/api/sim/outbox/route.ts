import { NextResponse } from "next/server";
import { guardSim } from "@/lib/sim/guard";
import { readOutbox } from "@/lib/mailer";

// Simulate mode only: the emails the app "sent", newest last, so tests can follow the links.
export async function GET(req: Request) {
  const refused = guardSim(req);
  if (refused) return refused;
  return NextResponse.json(readOutbox());
}
