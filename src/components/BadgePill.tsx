import { HomeIcon, ShieldCheckIcon, SparklesIcon, StarIcon } from "@heroicons/react/24/solid";
import { BADGE_TIERS, type BadgeKey } from "@/lib/rating-rules";

const LOOK: Record<BadgeKey, { Icon: typeof StarIcon; className: string }> = {
  NEWCOMER: { Icon: SparklesIcon, className: "bg-neutral-100 text-neutral-700" },
  NEIGHBOUR: { Icon: HomeIcon, className: "bg-brand-tint text-brand-navy" },
  TRUSTED: { Icon: ShieldCheckIcon, className: "bg-brand-navy text-white" },
  CURBSIDE_STAR: { Icon: StarIcon, className: "bg-brand-pink text-on-cta" },
};

/** A buyer's badge, shown to the seller on a booking and to the buyer on their account. */
export function BadgePill({ badge, size = "sm" }: { badge: BadgeKey; size?: "sm" | "lg" }) {
  const { Icon, className } = LOOK[badge];
  const tier = BADGE_TIERS.find((t) => t.key === badge)!;
  return (
    <span
      data-testid="buyer-badge"
      title={tier.hint}
      className={`inline-flex items-center gap-1.5 rounded-full font-display font-bold ${className} ${
        size === "lg" ? "px-4 py-1.5 text-base" : "px-3 py-1 text-sm"
      }`}
    >
      <Icon className={size === "lg" ? "h-5 w-5" : "h-4 w-4"} />
      {tier.label}
    </span>
  );
}

/** The buyer's badge as their picture: a big round icon in the badge's colours (account page). */
export function BadgeAvatar({ badge }: { badge: BadgeKey }) {
  const { Icon, className } = LOOK[badge];
  const tier = BADGE_TIERS.find((t) => t.key === badge)!;
  return (
    <span
      data-testid="buyer-badge"
      role="img"
      aria-label={`${tier.label} badge`}
      title={tier.hint}
      className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ring-4 ring-white ${className}`}
    >
      <Icon aria-hidden="true" className="h-10 w-10" />
    </span>
  );
}
