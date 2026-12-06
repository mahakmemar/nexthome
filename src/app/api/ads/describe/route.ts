import { NextRequest, NextResponse } from "next/server";
import { describePhotos } from "@/lib/describe-photo";
import { clientKey, tooMany } from "@/lib/rate-limit";

// Proposes a name and description from an ad's photos. Anyone filling in the post form can use it
// (they may not have signed up yet), so it is limited per visitor: every call costs money.
async function handlePOST(req: NextRequest) {
  if (tooMany(`describe:${clientKey(req)}`, 20, 60 * 60_000)) {
    return NextResponse.json({ error: "Too many suggestions for now. Write the description yourself or try again later." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const photos: unknown = body?.photos;
  if (!Array.isArray(photos) || photos.length === 0 || !photos.every((p) => typeof p === "string")) {
    return NextResponse.json({ error: "Add a photo first" }, { status: 400 });
  }
  const result = await describePhotos(photos as string[]);
  if (!result.ok) {
    return NextResponse.json({ error: "We couldn't write a suggestion this time.", reason: result.reason }, { status: result.reason === "no_photo" ? 400 : 503 });
  }
  return NextResponse.json(result.suggestion);
}
import { observeRoute } from "@/lib/observe-route";

export const POST = observeRoute("ad.describe", "/api/ads/describe", handlePOST);
