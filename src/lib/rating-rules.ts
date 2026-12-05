import { z } from "zod";
import { currentTime } from "@/lib/now";
import { parseDatedSlot, zonedTime } from "@/lib/slots";

// Pure rating rules: no database access, so client components can import this file.
//
// Posters rate the person who booked their ad (the "buyer") once the pick-up should
// have happened. The ratings add up to a reputation that posters see before they
// hand over an item, so people who don't show up are easy to spot.

export const OUTCOMES = [
  { key: "ON_TIME", label: "Came on time" },
  { key: "LATE", label: "Came late" },
  { key: "NO_SHOW", label: "Didn't show up" },
] as const;

export type OutcomeKey = (typeof OUTCOMES)[number]["key"];

export const MAX_COMMENT_LENGTH = 200;

export const ratingSchema = z
  .object({
    outcome: z.enum(["ON_TIME", "LATE", "NO_SHOW"]),
    stars: z.number().int().min(1, "Choose 1 to 5 stars").max(5, "Choose 1 to 5 stars").optional(),
    comment: z.string().trim().max(MAX_COMMENT_LENGTH, `Keep the comment under ${MAX_COMMENT_LENGTH} characters`).optional(),
  })
  // Someone who showed up gets stars. A no-show doesn't: there is nothing to score.
  .refine((r) => r.outcome === "NO_SHOW" || r.stars !== undefined, {
    message: "Choose a star rating",
    path: ["stars"],
  });

export type RatingInput = z.infer<typeof ratingSchema>;

/**
 * True once the booked time has begun, so it makes sense to say how it went.
 * Legacy undated slots have no clock to check, so those can be rated any time after booking.
 */
export function hasPickupStarted(slot: string | null | undefined, now = currentTime()) {
  const dated = slot ? parseDatedSlot(slot) : null;
  if (!dated) return true;
  return zonedTime(dated.y, dated.mo, dated.d, dated.startHour).getTime() <= now.getTime();
}

export type Reputation = {
  /** Ratings received, including no-shows. */
  total: number;
  onTime: number;
  late: number;
  noShows: number;
  /** Average of the star ratings (no-shows have none), or null if there are none. */
  averageStars: number | null;
};

export function summarize(rows: { outcome: string; stars: number | null }[]): Reputation {
  const starred = rows.filter((r) => r.stars !== null).map((r) => r.stars as number);
  return {
    total: rows.length,
    onTime: rows.filter((r) => r.outcome === "ON_TIME").length,
    late: rows.filter((r) => r.outcome === "LATE").length,
    noShows: rows.filter((r) => r.outcome === "NO_SHOW").length,
    averageStars: starred.length ? starred.reduce((a, b) => a + b, 0) / starred.length : null,
  };
}


/** Short parts for display, e.g. ["4.7 stars", "8 pick-ups", "88% on time", "1 no-show"]. */
export function reputationParts(r: Reputation): string[] {
  if (r.total === 0) return [];
  const parts: string[] = [];
  if (r.averageStars !== null) parts.push(`${r.averageStars.toFixed(1)} stars`);
  parts.push(`${r.total} ${r.total === 1 ? "pick-up" : "pick-ups"}`);
  parts.push(`${Math.round((r.onTime / r.total) * 100)}% on time`);
  if (r.noShows > 0) parts.push(`${r.noShows} ${r.noShows === 1 ? "no-show" : "no-shows"}`);
  return parts;
}

// ---- Buyer badges -------------------------------------------------------------------------
//
// A buyer earns a badge from how their pick-ups went. The first no-show keeps the badge but
// leaves a strike: the buyer is warned that the next one takes it away. The second no-show
// removes the badge and resets everything: pick-ups and strikes start again from zero.

export const BADGE_TIERS = [
  { key: "NEWCOMER", label: "Newcomer", hint: "No pick-ups yet" },
  { key: "NEIGHBOUR", label: "Neighbour", hint: "Has picked up an item" },
  { key: "TRUSTED", label: "Trusted", hint: "5+ pick-ups, 90%+ on time, 4+ stars" },
  { key: "CURBSIDE_STAR", label: "Curbside Star", hint: "15+ pick-ups, 95%+ on time, 4.5+ stars" },
] as const;

export type BadgeKey = (typeof BADGE_TIERS)[number]["key"];

/** No-shows (since the last reset) it takes to lose the badge. */
export const NO_SHOWS_TO_LOSE_BADGE = 2;

export type BadgeStatus = {
  badge: BadgeKey;
  /** No-shows since the last reset. At 1, one more takes the badge away. */
  strikes: number;
  /** The badge was reset by a no-show and nothing has been picked up since. */
  justReset: boolean;
  /** Pick-ups counted towards the badge (since the last reset). */
  pickups: number;
};

function tierFor(pickups: number, onTime: number, stars: number[]): BadgeKey {
  if (pickups === 0) return "NEWCOMER";
  const onTimeRate = onTime / pickups;
  const avg = stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 0;
  if (pickups >= 15 && onTimeRate >= 0.95 && avg >= 4.5) return "CURBSIDE_STAR";
  if (pickups >= 5 && onTimeRate >= 0.9 && avg >= 4) return "TRUSTED";
  return "NEIGHBOUR";
}

/** Works out a buyer's badge from their ratings, oldest first. */
export function badgeStatus(
  rows: { id?: string; outcome: string; stars: number | null; createdAt: Date }[],
): BadgeStatus {
  const ordered = [...rows].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id ?? "").localeCompare(b.id ?? ""),
  );
  let strikes = 0;
  let pickups = 0;
  let onTime = 0;
  let stars: number[] = [];
  let justReset = false;
  for (const row of ordered) {
    if (row.outcome === "NO_SHOW") {
      strikes += 1;
      if (strikes >= NO_SHOWS_TO_LOSE_BADGE) {
        strikes = 0;
        pickups = 0;
        onTime = 0;
        stars = [];
        justReset = true;
      }
      continue;
    }
    pickups += 1;
    if (row.outcome === "ON_TIME") onTime += 1;
    if (row.stars !== null) stars.push(row.stars);
    justReset = false;
  }
  return { badge: tierFor(pickups, onTime, stars), strikes, justReset, pickups };
}

export function badgeLabel(key: BadgeKey) {
  return BADGE_TIERS.find((t) => t.key === key)!.label;
}

/** What to tell the buyer about their badge, or null when there is nothing to say. */
export function badgeNotice(status: BadgeStatus): { tone: "warning" | "info"; text: string } | null {
  if (status.strikes === NO_SHOWS_TO_LOSE_BADGE - 1 && status.badge !== "NEWCOMER") {
    return {
      tone: "warning",
      text: `You missed a pick-up. Your ${badgeLabel(status.badge)} badge is safe for now, but one more no-show takes it away and starts you over as a Newcomer.`,
    };
  }
  if (status.justReset) {
    return {
      tone: "info",
      text: "Two no-shows took your badge away. You're a Newcomer again, and your pick-ups count from zero.",
    };
  }
  return null;
}
