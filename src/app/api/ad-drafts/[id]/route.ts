import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { draftDataSchema } from "@/lib/ad-drafts";
import { validatePhotoUrls } from "@/lib/uploads";
import { observeRoute } from "@/lib/observe-route";

type Context = { params: Promise<{ id: string }> };
async function handlePATCH(req: NextRequest, context: Context) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to save your ad" }, { status: 401 });
  const { id } = await context.params;
  const parsed = draftDataSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the draft details" }, { status: 400 });
  const photos = await validatePhotoUrls(parsed.data.photos);
  if (!photos.ok) return NextResponse.json({ error: photos.error }, { status: 400 });
  const result = await db.adDraft.updateMany({ where: { id, ownerId: user.id, publishedAdId: null }, data: { data: JSON.stringify(parsed.data) } });
  return result.count ? NextResponse.json({ saved: true }) : NextResponse.json({ error: "Draft not found" }, { status: 404 });
}
async function handleDELETE(_req: NextRequest, context: Context) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to discard your ad" }, { status: 401 });
  const { id } = await context.params;
  const result = await db.adDraft.deleteMany({ where: { id, ownerId: user.id, publishedAdId: null } });
  return result.count ? NextResponse.json({ discarded: true }) : NextResponse.json({ error: "Draft not found" }, { status: 404 });
}
export const PATCH = observeRoute("ad.draft.save", "/api/ad-drafts/[id]", handlePATCH);
export const DELETE = observeRoute("ad.draft.discard", "/api/ad-drafts/[id]", handleDELETE);
