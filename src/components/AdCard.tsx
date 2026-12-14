import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { adPriceLabel } from "@/lib/money";
import { bookingBadge } from "@/lib/slots";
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
}: {
  ad: AdCardAd;
  className?: string;
  /** Small extra line under the price, e.g. the time you booked. */
  note?: string;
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
