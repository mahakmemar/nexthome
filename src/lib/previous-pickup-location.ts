import "server-only";
import { db } from "@/lib/db";
import type { PreviousPickupLocation } from "@/lib/wizard";

/** Only call with the authenticated seller's ID; never expose another user's pickup details. */
export async function getPreviousPickupLocation(userId: string | null): Promise<PreviousPickupLocation | null> {
  if (!userId) return null;
  const previous = await db.ad.findFirst({
    where: { posterId: userId, NOT: { address: "" } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { address: true, publicArea: true, latitude: true, longitude: true },
  });
  return previous && previous.address.trim().length >= 3 ? { ...previous, publicArea: previous.publicArea ?? "" } : null;
}
