import { publicUserSelect } from "@/lib/user";
import { PickupSignInNote } from "@/components/PickupSignInNote";
import Link from "next/link";
import { PickupDay } from "@/components/PickupDay";
import { notFound } from "next/navigation";
import { ChevronLeftIcon } from "@heroicons/react/24/outline";
import { db } from "@/lib/db";
import { PhotoCarousel } from "@/components/PhotoCarousel";
import { CancelSpotButton } from "@/components/CancelSpotButton";
import { ClaimSection } from "@/components/ClaimSection";
import { SellerTimesSection } from "@/components/SellerTimesSection";
import { RateBuyerForm } from "@/components/RateBuyerForm";
import { ReputationLine } from "@/components/ReputationLine";
import { OUTCOMES, hasPickupStarted } from "@/lib/rating-rules";
import { getBadgeStatus, getReputation } from "@/lib/ratings";
import { getThread, getThreadAccess } from "@/lib/messages";
import { MessagesSection } from "@/components/MessagesSection";
import { BadgePill } from "@/components/BadgePill";
import { releaseMissedPickups } from "@/lib/auto-release";
import { currentMs } from "@/lib/now";
import { getRules } from "@/lib/rules";
import { APP_TIME_ZONE, bookedSentence, bookingPhase, bookingStatusSentence, canSayOnTheWay, groupSlotsByDay, isSlotInPast, onTheWayWindow, parseSlots, slotLabel } from "@/lib/slots";
import { OnTheWayButton } from "@/components/OnTheWayButton";
import { getSessionUser } from "@/lib/session";
import { countActiveBookings } from "@/lib/bookings";
import { SIZES } from "@/lib/types";
import { timeAgo } from "@/lib/time";
import { adPriceLabel } from "@/lib/money";
import { AdViewTracker } from "@/components/AdViewTracker";
import { SellerAdActions } from "@/components/SellerAdActions";
import { AdWaitlist } from "@/components/AdWaitlist";
import { PickupLocation } from "@/components/PickupLocation";
import { adForViewer } from "@/lib/pickup-privacy";
import { facebookGroupPost } from "@/lib/facebook-post";
import { FacebookShareLink } from "@/components/FacebookShareLink";
import { publicListingUrl } from "@/lib/facebook-share";
import { FacebookShare } from "@/components/FacebookShare";
import { listingShareMetadata } from "@/lib/listing-share";
import { appUrl } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ad = await db.ad.findUnique({ where: { id }, select: { id: true, title: true, description: true, photos: true, isPaused: true, status: true, price: true, publicArea: true } });
  return listingShareMetadata(ad, appUrl());
}

export default async function AdDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ slot?: string }>;
}) {
  const { id } = await params;
  const { slot: initialSlot } = await searchParams;
  await releaseMissedPickups();
  const viewer = await getSessionUser();
  const bookedCount = viewer ? await countActiveBookings(viewer.id) : 0;
  const ad = await db.ad.findUnique({ where: { id }, include: { claimedBy: { select: publicUserSelect }, poster: { select: publicUserSelect } } });
  if (!ad || ad.isPaused && ad.posterId !== viewer?.id) notFound();

  // The poster sees how reliable the buyer has been, and rates the pick-up afterwards.
  const isPoster = Boolean(viewer && ad.posterId === viewer.id);
  const canWait = ad.status === "CLAIMED" && !isPoster && ad.claimedById !== viewer?.id;
  const waitlistEntry = canWait && viewer ? await db.adWaitlist.findUnique({ where: { adId_userId: { adId: ad.id, userId: viewer.id } }, select: { availableAt: true } }) : null;
  const buyerReputation =
    isPoster && ad.claimedById ? await getReputation(ad.claimedById) : null;
  // Messages: only the poster and the buyer who booked, and only once the ad is booked.
  const threadAccess = viewer ? await getThreadAccess(ad.id, viewer.id) : null;
  const thread = viewer && threadAccess ? await getThread(threadAccess, viewer.id) : [];
  const buyerBadge = isPoster && ad.claimedById ? await getBadgeStatus(ad.claimedById) : null;
  const myRating =
    isPoster && ad.status === "COMPLETED"
      ? await db.rating.findFirst({ where: { adId: ad.id, raterId: ad.posterId } })
      : null;

  // An automatic no-show the poster can still correct ("they actually came").
  const releasedNoShow = isPoster
    ? await db.rating.findFirst({
        where: {
          adId: ad.id,
          source: "SYSTEM",
          correctedAt: null,
          createdAt: { gte: new Date(currentMs() - getRules().undoWindowMs) },
        },
        orderBy: { createdAt: "desc" },
        include: { ratedUser: { select: publicUserSelect } },
      })
    : null;

  const photos: string[] = JSON.parse(ad.photos || "[]");
  // Dated slots expire; only offer the ones that are still ahead.
  const offered = parseSlots(ad.timeSlots);
  const upcoming = offered.filter((slot) => !isSlotInPast(slot));

  return (
    <div className="pb-36 desktop:grid desktop:grid-cols-2 desktop:items-start desktop:gap-10 desktop:px-8 desktop:py-8 desktop:pb-10">
      <AdViewTracker adId={ad.id} />
      <div className="relative desktop:sticky desktop:top-24">
        <PhotoCarousel photos={photos} alt={ad.title} />
        <Link data-observe="navigation" data-observe-target="navigation.navigate.1"
          href="/"
          aria-label="Back to home"
          className="absolute left-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
      </div>

      <div className="px-4 py-5 desktop:px-0 desktop:py-0">
        <h1 className="text-3xl font-extrabold leading-tight text-foreground">{ad.title}</h1>
        <div className="mt-2 flex items-center gap-3">
          {ad.price !== 0 ? (
            <span className="font-display text-2xl font-extrabold text-foreground">{adPriceLabel(ad.price)}</span>
          ) : (
            <span className="inline-block -rotate-2 rounded-md bg-brand-pink px-3 py-1 font-display text-lg font-extrabold text-on-cta">
              Free
            </span>
          )}
          <span className="text-sm text-neutral-500">{timeAgo(ad.createdAt)}</span>
        </div>

        {ad.price < 0 && <p className="mt-2 text-sm text-neutral-600">The seller pays this amount to the person who picks up the item.</p>}

        <p className="mt-4 whitespace-pre-line text-neutral-700">{ad.description}</p>

        {isPoster && !ad.isPaused && ad.status === "ACTIVE" && <FacebookShare prominent title={ad.title} description={ad.description} price={ad.price} publicArea={ad.publicArea} status={ad.status} adUrl={publicListingUrl(ad.id, appUrl())} />}

        {isPoster && (ad.status === "ACTIVE" || ad.status === "CLAIMED") && (
          <SellerTimesSection key={`${ad.id}:${ad.status}`} adId={ad.id} timeSlots={ad.status === "CLAIMED" ? offered : upcoming} contentVersion={ad.contentVersion} booked={ad.status === "CLAIMED"} bookedSlot={ad.claimedSlot} />
        )}
        {ad.status === "ACTIVE" && !isPoster && (
          <ClaimSection
            adId={ad.id}
            contentVersion={ad.contentVersion}
            timeSlots={upcoming}
            expired={upcoming.length === 0}
            signedIn={Boolean(viewer)}
            initialSlot={initialSlot}
            atLimit={bookedCount >= getRules().maxActiveBookings}
            maxBookings={getRules().maxActiveBookings}
          />
        )}

        {ad.status === "CLAIMED" && (
          <div className="mt-6 rounded-[var(--radius-card)] bg-brand-green/10 p-4 text-center text-sm font-semibold text-brand-green">
            {viewer && ad.claimedById === viewer.id ? (
              <>
                <p>{bookedSentence(ad.claimedSlot)}</p>
                {ad.onTheWayAt ? (
                  <p className="mt-2" data-testid="on-the-way-sent">
                    You told {ad.poster.name} you&apos;re on the way.
                  </p>
                ) : canSayOnTheWay(ad.claimedSlot, getRules().remindBuyerBeforeSlotMs) ? (
                  <div role="status" data-testid="on-the-way-reminder" className="mt-3 rounded-[var(--radius-btn)] bg-white p-3 text-neutral-800">
                    <p>If you&apos;re on the way, notify the seller.</p>
                    <OnTheWayButton adId={ad.id} />
                  </div>
                ) : (
                  (() => {
                    const window = onTheWayWindow(ad.claimedSlot, getRules().remindBuyerBeforeSlotMs);
                    return window && currentMs() < window.opens.getTime() ? (
                      <p className="mt-1 font-normal">
                        From {window.opens.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE })} that day you can let the seller know you&apos;re on the way.
                      </p>
                    ) : null;
                  })()
                )}
                <p className="mt-1 font-normal">
                  If you can&apos;t make it, cancel your spot as soon as possible.
                </p>
                <CancelSpotButton adId={ad.id} />
              </>
            ) : (
              <>
                <p data-testid="booking-status">
                  {bookingStatusSentence(ad.claimedBy?.name ?? "A helper", ad.claimedSlot, Boolean(ad.onTheWayAt))}
                </p>
                {ad.claimedSlot && (ad.onTheWayAt || bookingPhase(ad.claimedSlot) === "during") && (
                  <p className="mt-1">Time: {slotLabel(ad.claimedSlot)}</p>
                )}
                {isPoster && buyerBadge && (
                  <p className="mt-2">
                    <BadgePill badge={buyerBadge.badge} />
                  </p>
                )}
                {isPoster && buyerReputation && (
                  <p className="mt-2 text-xs font-normal">
                    <ReputationLine reputation={buyerReputation} />
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {ad.status === "CLAIMED" && viewer && ad.claimedById === viewer.id && viewer.email && !viewer.passwordHash && <PickupSignInNote />}
        {canWait && <AdWaitlist adId={ad.id} signedIn={!!viewer} initialJoined={!!waitlistEntry && !waitlistEntry.availableAt} />}
        {ad.status === "CLAIMED" && viewer && ad.claimedById === viewer.id && (
          // One time per item: the booked time is yours, and every other time is unavailable
          // until you cancel.
          <section aria-labelledby="item-times" className="mt-4">
            <h2 id="item-times" className="text-base font-bold text-neutral-900">
              Times for this item
            </h2>
            <p className="mb-3 text-sm text-neutral-500">
              You can book one time per item. Cancel your spot to pick a different time.
            </p>
            <div className="space-y-3">
              {groupSlotsByDay(parseSlots(ad.timeSlots)).map((day) => (
                <PickupDay key={day.key} title={day.title} initiallyOpen={day.items.some(item => item.slot === ad.claimedSlot)}>
                  <div className="grid grid-cols-2 gap-2">
                    {day.items.map((item) =>
                      item.slot === ad.claimedSlot ? (
                        <div
                          key={item.slot}
                          data-testid="my-slot"
                          className="rounded-[var(--radius-btn)] border border-brand-navy bg-brand-navy py-3 text-center text-sm font-semibold text-white"
                        >
                          {item.label}
                          <span className="block text-[11px] font-normal">Your booking</span>
                        </div>
                      ) : (
                        <div
                          key={item.slot}
                          data-testid="unavailable-slot"
                          aria-disabled="true"
                          className="rounded-[var(--radius-btn)] border border-brand-border bg-neutral-100 py-3 text-center text-sm font-semibold text-neutral-400 line-through"
                        >
                          {item.label}
                          <span className="block text-[11px] font-normal no-underline">Unavailable</span>
                        </div>
                      ),
                    )}
                  </div>
                </PickupDay>
              ))}
            </div>
          </section>
        )}
        {ad.status === "CLAIMED" && isPoster && ad.claimedById && (
          hasPickupStarted(ad.claimedSlot) ? (
            <RateBuyerForm adId={ad.id} buyerName={ad.claimedBy?.name ?? "the helper"} />
          ) : (
            <p className="mt-3 text-center text-xs text-neutral-500">
              You can rate the pick-up once the booked time has started.
            </p>
          )
        )}
        {releasedNoShow && (
          <RateBuyerForm
            adId={ad.id}
            buyerName={releasedNoShow.ratedUser.name}
            correctRatingId={releasedNoShow.id}
          />
        )}
        {threadAccess && (
          <MessagesSection
            adId={ad.id}
            otherName={threadAccess.otherName}
            initialMessages={thread}
            initialCanSend={threadAccess.canSend}
          />
        )}
        {ad.status === "COMPLETED" && (
          <div className="mt-6 rounded-[var(--radius-card)] bg-neutral-100 p-4 text-center text-sm font-semibold text-neutral-500">
            <p>This task has been completed.</p>
            {myRating && (
              <p className="mt-1 font-normal">
                You rated {ad.claimedBy?.name ?? "the helper"}:{" "}
                {OUTCOMES.find((o) => o.key === myRating.outcome)?.label}
                {myRating.stars ? ` · ${"★".repeat(myRating.stars)}` : ""}
              </p>
            )}
          </div>
        )}
        {isPoster && <SellerAdActions ad={ad} />}
        {!isPoster && !ad.isPaused && ad.status === "ACTIVE" && <div className="mt-4"><FacebookShareLink adUrl={publicListingUrl(ad.id, appUrl())} post={facebookGroupPost({ title: ad.title, description: ad.description, price: ad.price, publicArea: ad.publicArea, status: ad.status, adUrl: publicListingUrl(ad.id, appUrl()) })} /></div>}

        <div role="group" aria-label="Item size" className="mt-4 grid grid-cols-4 gap-2">
          {SIZES.map((size) => (
            <div
              key={size.key}
              className={`rounded-[var(--radius-btn)] border p-3 text-center text-sm font-semibold ${
                size.key === ad.size
                  ? "border-brand-navy bg-brand-navy text-white"
                  : "border-brand-border text-neutral-600"
              }`}
            >
              {size.label}
            </div>
          ))}
        </div>
        <PickupLocation ad={adForViewer(ad, viewer?.id ?? null)} isPoster={isPoster} />
      </div>
    </div>
  );
}
