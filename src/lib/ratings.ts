import { db } from "@/lib/db";
import { badgeStatus, summarize, type BadgeStatus, type Reputation } from "@/lib/rating-rules";

// Server-only: reads ratings from the database. Client components must import
// from "@/lib/rating-rules" instead, which has no database code in it.

export async function getReputation(userId: string): Promise<Reputation> {
  const rows = await db.rating.findMany({
    where: { ratedUserId: userId },
    select: { outcome: true, stars: true },
  });
  return summarize(rows);
}

export async function getBadgeStatus(userId: string): Promise<BadgeStatus> {
  const rows = await db.rating.findMany({
    where: { ratedUserId: userId },
    select: { id: true, outcome: true, stars: true, createdAt: true },
  });
  return badgeStatus(rows);
}
