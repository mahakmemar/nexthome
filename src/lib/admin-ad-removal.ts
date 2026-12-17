import { z } from "zod";
import { db } from "@/lib/db";

export const removeAdSchema = z.object({
  confirmed: z.literal(true),
  confirmedAgain: z.literal(true),
  expectedVersion: z.number().int().min(0),
  expectedUpdatedAt: z.string().datetime(),
});
export class AdRemovalConflict extends Error {}

export async function removeAdminAd(id: string, input: z.input<typeof removeAdSchema>) {
  const data = removeAdSchema.parse(input);
  return db.$transaction(async tx => {
    const ad = await tx.ad.findUnique({ where: { id }, select: { contentVersion: true, updatedAt: true } });
    if (!ad) return { removed: true };
    if (ad.contentVersion !== data.expectedVersion || ad.updatedAt.toISOString() !== data.expectedUpdatedAt) {
      throw new AdRemovalConflict("This ad changed. Refresh the dashboard and review it before removing it.");
    }
    // Foreign-key cascades remove this ad's messages, ratings, views and waitlist.
    // Published draft markers remain, preventing an old publish retry from recreating it.
    const removed = await tx.ad.deleteMany({ where: { id, contentVersion: data.expectedVersion, updatedAt: new Date(data.expectedUpdatedAt) } });
    if (!removed.count) throw new AdRemovalConflict("This ad changed. Refresh before trying again.");
    return { removed: true };
  });
}
