import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { adPriceLabel } from "@/lib/money";
import { bookingBadge } from "@/lib/slots";
import { CheckIcon, ClockIcon } from "@heroicons/react/24/outline";
import { isSimulate } from "@/lib/sim/state";

type AdCardAd = {
  id: string;
  title: string;
  price: number;
  status: string;
  isPaused?: boolean;
  publicArea?: string | null;
  photos: string; // JSON-encoded string[]
  /** When the helper said they're on the way, for the badge on a booked ad. */
  onTheWayAt?: Date | null;
  /** Who posted the ad, and who booked it. Simulate mode shows both names on the card. */
  posterId?: string;
  claimedById?: string | null;
};

export async function AdCard({
  ad,
  className = "",
  note,
  variant = "default",
  pickupTime,
}: {
  ad: AdCardAd;
  className?: string;
  /** Small extra line under the price, e.g. the time you booked. */
  note?: string;
  variant?: "default" | "browse" | "picked-up";
  pickupTime?: string;
}) {
  const photos: string[] = JSON.parse(ad.photos || "[]");
  const cover = photos[0];

  // In simulate mode, say right on the card which user has this ad up and who booked it, so you
  // can tell the seller and the buyer apart at a glance.
  let posterName: string | null = null;
  let buyerName: string | null = null;
  if (isSimulate()) {
    const ids = [ad.posterId, ad.claimedById].filter((id): id is string => Boolean(id));
    const people = ids.length ? await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
    const nameOf = (id?: string | null) => people.find((p) => p.id === id)?.name ?? null;
    posterName = nameOf(ad.posterId);
    buyerName = nameOf(ad.claimedById);
  }

  if (variant !== "default") {
    const pickedUp = variant === "picked-up";
    return <Link data-observe="AdCard" data-observe-target="AdCard.navigate.1" href={`/ads/${ad.id}`}
      className={`group min-w-0 ${pickedUp ? "flex items-center gap-3 rounded-2xl border border-brand-border bg-background p-3" : "block"} ${className}`}>
      <div className={`relative overflow-hidden rounded-xl bg-brand-tint ${pickedUp ? "h-20 w-20 shrink-0" : "aspect-[1.15] w-full"}`}>
        {cover && <Image src={cover} alt={ad.title} fill className={`object-cover transition-transform group-hover:scale-[1.03] ${pickedUp ? "saturate-75" : ""}`} sizes={pickedUp ? "80px" : "(min-width: 1024px) 280px, (min-width: 768px) 30vw, 45vw"} />}
        {!pickedUp && ad.status === "ACTIVE" && !ad.isPaused && <span className="absolute left-2 top-2 rounded-md bg-white/95 px-2 py-1 text-xs font-bold text-brand-navy shadow-sm">{adPriceLabel(ad.price)}</span>}
        {ad.isPaused && <span className="absolute inset-x-0 top-0 bg-neutral-700 px-2 py-1 text-center text-xs font-semibold text-white">Paused</span>}
        {ad.status === "CLAIMED" && <span data-testid="booking-badge" className="absolute inset-x-0 top-0 bg-brand-green px-2 py-1 text-center text-[10px] font-bold text-white">{bookingBadge(Boolean(ad.onTheWayAt))}</span>}
      </div>
      <div className={`min-w-0 ${pickedUp ? "flex-1" : "px-0.5 pb-1 pt-3"}`}>
        <p className="break-words font-display text-base font-bold leading-snug text-brand-navy">{ad.title}</p>
        {ad.status === "CLAIMED" && <p className="mt-1 text-xs font-semibold text-brand-navy">{adPriceLabel(ad.price)}</p>}
        {ad.publicArea && <p className="mt-1 break-words text-xs text-neutral-600">{ad.publicArea}</p>}
        {pickupTime && <p className="mt-1.5 flex items-start gap-1 text-xs leading-relaxed text-brand-green"><ClockIcon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{pickupTime}</span></p>}
        {note && <p className="mt-1 break-words text-xs leading-relaxed text-neutral-600">{note}</p>}
        {pickedUp && <span data-testid="picked-up-badge" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-green"><CheckIcon aria-hidden="true" className="h-3 w-3" />Picked up</span>}
        {posterName && <div data-testid="sim-people" className="mt-2 rounded bg-yellow-300 px-2 py-1 text-[10px] text-neutral-900"><p>Posted by {posterName}</p>{buyerName && <p>Booked by {buyerName}</p>}</div>}
      </div>
      {pickedUp && <CheckIcon aria-hidden="true" className="hidden h-6 w-6 shrink-0 rounded-full bg-brand-tint p-1 text-brand-green sm:block" />}
    </Link>;
  }

  return (
    <Link data-observe="AdCard" data-observe-target="AdCard.navigate.1"
      href={`/ads/${ad.id}`}
      className={`relative flex-none overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white ${className}`}
    >
      <div className="relative h-36 w-full bg-brand-tint">
        {cover && (
          <Image
            src={cover}
            alt={ad.title}
            fill
            className="object-cover"
            sizes="220px"
          />
        )}

        {posterName && (
          <div
            data-testid="sim-people"
            className={`absolute inset-x-0 z-10 bg-yellow-300 px-2 py-0.5 text-[11px] font-semibold leading-tight text-neutral-900 ${
              ad.status !== "ACTIVE" || ad.isPaused ? "top-6" : "top-0"
            }`}
          >
            <p className="truncate">Posted by {posterName}</p>
            {buyerName && <p className="truncate">Booked by {buyerName}</p>}
          </div>
        )}

        {ad.isPaused && <div className="absolute inset-x-0 top-0 bg-neutral-700 px-2 py-1 text-center text-[11px] font-semibold text-white">Paused</div>}

        {ad.status === "COMPLETED" && (
          <div
            data-testid="completed-badge"
            className="absolute inset-x-0 top-0 bg-neutral-700 px-2 py-1 text-center text-[11px] font-semibold text-white"
          >
            Completed
          </div>
        )}

        {ad.status === "CLAIMED" && (
          <div
            data-testid="booking-badge"
            className="absolute inset-x-0 top-0 bg-brand-green px-2 py-1 text-center text-[11px] font-semibold text-white"
          >
            {bookingBadge(Boolean(ad.onTheWayAt))}
          </div>
        )}
      </div>

      {ad.status === "COMPLETED" && <span data-testid="picked-up-badge" className="absolute left-2 top-2 rounded-md bg-brand-navy px-2 py-1 text-xs font-semibold text-white">Picked up</span>}

      {/* The label under the photo, like the tag tied to a chair on the curb. */}
      <div className="relative px-3 pb-3 pt-3.5">
        <span aria-hidden="true" className="absolute -left-2 -top-2 h-4 w-4 rounded-full border border-brand-border bg-white" />
        <span aria-hidden="true" className="absolute -right-2 -top-2 h-4 w-4 rounded-full border border-brand-border bg-white" />
        <p className="truncate font-display text-[15px] font-bold leading-tight text-foreground">{ad.title}</p>
        <p className="mt-1.5">
          {ad.price !== 0 ? (
            <span className="font-display text-base font-extrabold text-foreground">{adPriceLabel(ad.price)}</span>
          ) : (
            <span className="inline-block -rotate-2 rounded-md bg-brand-pink px-2 py-0.5 font-display text-sm font-extrabold text-on-cta">
              Free
            </span>
          )}
        </p>
        {ad.publicArea && <p className="mt-1 truncate text-xs text-neutral-600">{ad.publicArea}</p>}
        {note && <p className="mt-1 truncate text-xs text-neutral-600">{note}</p>}
      </div>
    </Link>
  );
}
