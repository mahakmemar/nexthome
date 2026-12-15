import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { batchDraftSchema } from "@/lib/ad-drafts";
import { validatePhotoUrls } from "@/lib/uploads";
import { validateOfferedSlots } from "@/lib/slots";
import { observeRoute } from "@/lib/observe-route";

async function handlePOST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to save your ads" }, { status: 401 });
  const parsed = batchDraftSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the items, address and pickup times" }, { status: 400 });
  for (const item of parsed.data.items) {
    const photos = await validatePhotoUrls(item.data.photos);
    if (!photos.ok) return NextResponse.json({ error: photos.error }, { status: 400 });
    const slots = validateOfferedSlots(item.data.timeSlots);
    if (!slots.ok) return NextResponse.json({ error: slots.error }, { status: 400 });
  }
  // Stable client-generated IDs make a retry safe without duplicating drafts.
  const ids = parsed.data.items.map(item => item.id);
  const result = await db.$transaction(async tx => {
    const existing = await tx.adDraft.findMany({ where: { id: { in: ids } } });
    if (existing.some(draft => draft.ownerId !== user.id)) return false;
    for (const item of parsed.data.items) {
      await tx.adDraft.upsert({ where: { id: item.id }, update: {}, create: { id: item.id, ownerId: user.id, data: JSON.stringify(item.data) } });
    }
    return true;
  });
  if (!result) return NextResponse.json({ error: "Unable to save these drafts" }, { status: 409 });
  return NextResponse.json({ ids }, { status: 201 });
}
export const POST = observeRoute("ad.drafts.create", "/api/ad-drafts", handlePOST);
