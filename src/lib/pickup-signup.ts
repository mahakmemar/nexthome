import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { isSlotInPast, parseSlots } from "@/lib/slots";

/** Create only a NEW account. An email address is never a credential for an existing account. */
export async function createPickupAccount(input: { email: string; adId: string; slot: string }, now = currentTime()) {
  if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) return { error: "ACCOUNT_EXISTS" as const };
  const ad = await db.ad.findUnique({ where: { id: input.adId }, select: { status: true, isPaused: true, timeSlots: true } });
  if (!ad || ad.status !== "ACTIVE" || ad.isPaused || !parseSlots(ad.timeSlots).includes(input.slot) || isSlotInPast(input.slot, now)) {
    return { error: "PICKUP_UNAVAILABLE" as const };
  }
  try {
    const user = await db.user.create({
      data: { email: input.email, name: input.email.split("@")[0], createdAt: now },
      select: { id: true, email: true },
    });
    return { user };
  } catch (error) {
    // The unique constraint also protects concurrent signup attempts. Never upsert or sign
    // in the existing account, whether it uses a password, email codes or a social provider.
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return { error: "ACCOUNT_EXISTS" as const };
    throw error;
  }
}
