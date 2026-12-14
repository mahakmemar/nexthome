import Link from "next/link";
import { db } from "@/lib/db";
import {
  NEARBY_KM,
  boundingBox,
  formatDistance,
  haversineDistanceKm,
  parseSearchArea,
} from "@/lib/geo";
import { AdCard } from "@/components/AdCard";
import { BookedAdsNotice } from "@/components/BookedAdsNotice";
import { HorizontalScroller } from "@/components/HorizontalScroller";
import { LocationSearch } from "@/components/LocationSearch";
import { getSessionUser } from "@/lib/session";
import { releaseMissedPickups } from "@/lib/auto-release";
import { canSayOnTheWay, onTheWayWindow, slotLabel } from "@/lib/slots";
import { getRules } from "@/lib/rules";
import { UserGroupIcon } from "@heroicons/react/24/outline";
import { TagMark } from "@/components/TagMark";
import { adForViewer, approximatePickupPoint, PICKUP_AREA_GRID } from "@/lib/pickup-privacy";

export const dynamic = "force-dynamic";

const SHOW_REFERRAL_SECTION = false;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ lat?: string; lon?: string; place?: string }>;
}) {
  // A place picked in the search box arrives as ?lat=&lon=&place=. With one, show only
  // ads within NEARBY_KM of it, nearest first. Without one, show the newest ads.
  const area = parseSearchArea(await searchParams);
  // Put missed pick-ups back up before listing, so released ads show as available.
  await releaseMissedPickups();
  let shown: { ad: Awaited<ReturnType<typeof db.ad.findMany>>[number]; km: number | null }[];
  if (area) {
    const box = boundingBox(area.latitude, area.longitude, NEARBY_KM);
    const candidates = await db.ad.findMany({
      where: {
        status: { in: ["ACTIVE", "CLAIMED"] },
        isPaused: false,
        latitude: { gte: box.minLat - PICKUP_AREA_GRID / 2, lte: box.maxLat + PICKUP_AREA_GRID / 2 },
        longitude: { gte: box.minLon - PICKUP_AREA_GRID / 2, lte: box.maxLon + PICKUP_AREA_GRID / 2 },
      },
    });
    shown = candidates
      .flatMap(ad => {
        const point = approximatePickupPoint(ad);
        return point ? [{ ad, km: haversineDistanceKm(area.latitude, area.longitude, point.latitude, point.longitude) }] : [];
      })
      .filter((item) => item.km <= NEARBY_KM)
      .sort((a, b) => a.km - b.km)
      .slice(0, 30);
  } else {
    const newest = await db.ad.findMany({
      where: { status: { in: ["ACTIVE", "CLAIMED"] }, isPaused: false },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    shown = newest.map((ad) => ({ ad, km: null }));
  }
  const completedBox = area ? boundingBox(area.latitude, area.longitude, NEARBY_KM) : null;
  const completedCandidates = await db.ad.findMany({
    where: { status: "COMPLETED", isPaused: false, ...(completedBox ? {
      latitude: { gte: completedBox.minLat - PICKUP_AREA_GRID / 2, lte: completedBox.maxLat + PICKUP_AREA_GRID / 2 },
      longitude: { gte: completedBox.minLon - PICKUP_AREA_GRID / 2, lte: completedBox.maxLon + PICKUP_AREA_GRID / 2 },
    } : {}) },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    ...(!area ? { take: 30 } : {}),
  });
  const completed = completedCandidates.filter(ad => {
    if (!area) return true;
    const point = approximatePickupPoint(ad);
    return point && haversineDistanceKm(area.latitude, area.longitude, point.latitude, point.longitude) <= NEARBY_KM;
  }).slice(0, 30);
  const sectionTitle = area ? `Ads near ${area.place}` : "Ads in your area";

  // The logged-in person's name, and the ads they have booked to pick up.
  const viewer = await getSessionUser();
  const booked = viewer
    ? await db.ad.findMany({
        where: { status: "CLAIMED", claimedById: viewer.id },
        orderBy: { claimedAt: "desc" },
      })
    : [];
  // The in-app reminder: from 1 hour before a dated booking until it ends, ask the buyer to let
  // the seller know they're on the way.
  const remindBefore = getRules().remindBuyerBeforeSlotMs;
  const reminders = booked.filter(
    (ad) => !ad.onTheWayAt && onTheWayWindow(ad.claimedSlot, remindBefore) && canSayOnTheWay(ad.claimedSlot, remindBefore),
  );

  return (
    <div className="pb-6">
      {reminders.map((ad) => (
        <div
          key={ad.id}
          role="status"
          data-testid="home-reminder"
          className="mx-4 mt-4 rounded-[var(--radius-card)] bg-amber-50 p-4 text-sm text-neutral-800"
        >
          <p className="font-semibold">
            Your pick-up of &ldquo;{ad.title}&rdquo; is {ad.claimedSlot ? slotLabel(ad.claimedSlot) : "soon"}.
          </p>
          <p className="mt-1">If you&apos;re on the way, notify the seller.</p>
          <Link data-observe="navigation" data-observe-target="navigation.navigate.11" href={`/ads/${ad.id}`} className="mt-2 inline-block font-bold text-brand-navy underline">
            Open the booking
          </Link>
        </div>
      ))}
      <header className="px-5 pb-4 pt-6 pr-24 min-[430px]:pr-5 desktop:px-8 desktop:pt-10">
        <div className="flex items-center gap-2 desktop:hidden">
          <TagMark className="h-7 w-7 text-brand-navy [--tag-hole:#ffffff]" />
          <span className="font-display text-2xl font-extrabold tracking-tight text-brand-navy">
            SwapCommunity
          </span>
        </div>
        <p className="mt-1 text-sm text-neutral-600 desktop:mt-0 desktop:font-display desktop:text-4xl desktop:font-bold desktop:text-foreground">Good things, right next door.</p>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-neutral-700 desktop:text-xl">
          Skip the back-and-forth and give your stuff away on your schedule.
        </p>

        {viewer ? (
          <p className="mt-4 font-display text-lg font-bold text-foreground">Hello {viewer.name}</p>
        ) : (
          // Nobody is logged in: offer the way in, right under the name.
          <p data-testid="home-auth-links" className="mt-4 flex flex-wrap items-center gap-2">
            <Link data-observe="navigation" data-observe-target="navigation.navigate.12"
              href="/login"
              className="rounded-[var(--radius-btn)] bg-brand-pink px-4 py-2 text-sm font-bold text-on-cta"
            >
              Log in or sign up
            </Link>
          </p>
        )}
      </header>

      <ol className="mx-5 mb-5 desktop:mx-8 desktop:mb-8 desktop:py-5 grid grid-cols-3 gap-2 border-y border-brand-border py-3 text-sm text-neutral-700">
        {[
          { label: "Find it", paths: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "m21 21-4.3-4.3"] },
          { label: "Pick a time", paths: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M12 7v5l3 2"] },
          {
            label: "Pick it up",
            paths: ["M6 7h12l1 13H5L6 7Z", "M9 10V6a3 3 0 0 1 6 0v4"],
          },
        ].map(({ label, paths }) => (
          <li key={label} className="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-brand-tint text-brand-navy">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {paths.map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
            </span>
            <span className="font-medium">{label}</span>
          </li>
        ))}
      </ol>

      <LocationSearch key={area ? `${area.latitude},${area.longitude}` : "all"} initialPlace={area?.place} />

      <section className="px-4 py-5 desktop:px-8">
        <h2 className="text-xl font-bold text-neutral-900">{sectionTitle}</h2>
        {area ? (
          <p className="mb-3 mt-1 text-sm text-neutral-500">
            Within {NEARBY_KM} km, nearest first. Distances are approximate.{" "}
            <Link data-observe="navigation" data-observe-target="navigation.navigate.13" href="/" className="font-semibold text-brand-blue">
              Show all ads
            </Link>
          </p>
        ) : (
          <div className="mb-3" />
        )}
        {shown.some(({ ad }) => ad.status === "CLAIMED") && <BookedAdsNotice />}
        <HorizontalScroller label={sectionTitle}>
          {shown.map(({ ad, km }) => (
            <AdCard
              key={ad.id}
              ad={adForViewer(ad, null)}
              className="w-44 snap-start desktop:w-full"
              note={[ad.status === "CLAIMED" ? "Booked · awaiting pick-up" : null, km !== null ? `About ${formatDistance(km)}` : null].filter(Boolean).join(" · ") || undefined}
            />
          ))}
          {shown.length === 0 &&
            (area ? (
              <p className="text-sm text-neutral-500">
                No ads within {NEARBY_KM} km of {area.place}.{" "}
                <Link data-observe="navigation" data-observe-target="navigation.navigate.14" href="/" className="font-semibold text-brand-blue">
                  Show all ads
                </Link>
              </p>
            ) : (
              <p className="text-sm text-neutral-500">
                No ads yet — be the first to post one.
              </p>
            ))}
        </HorizontalScroller>
      </section>

      {viewer && (
        <section className="px-4 pb-5 desktop:px-8">
          <h2 className="mb-3 text-xl font-bold text-neutral-900">Ads you have booked to pick up</h2>
          <HorizontalScroller label="Ads you have booked to pick up">
            {booked.map((ad) => (
              <AdCard
                key={ad.id}
                ad={adForViewer(ad, null)}
                className="w-44 snap-start desktop:w-full"
                note={ad.claimedSlot ? slotLabel(ad.claimedSlot) : undefined}
              />
            ))}
            {booked.length === 0 && (
              <p className="text-sm text-neutral-500">
                You haven&apos;t booked any ads to pick up yet.
              </p>
            )}
          </HorizontalScroller>
        </section>
      )}

      <section aria-labelledby="picked-up-heading" className="px-4 py-5 desktop:px-8">
        <h2 id="picked-up-heading" className="text-xl font-bold text-neutral-900">Already picked up</h2>
        <p className="mb-3 mt-1 text-sm text-neutral-500">These items have found a new home and are no longer available for pickup.</p>
        <HorizontalScroller label="Completed pickup ads">
          {completed.map(ad => <AdCard key={ad.id} ad={adForViewer(ad, null)} className="w-44 snap-start desktop:w-full" note="Already picked up" />)}
          {completed.length === 0 && <p className="text-sm text-neutral-500">{area ? `No completed pickups near ${area.place} yet.` : "No completed pickups yet."}</p>}
        </HorizontalScroller>
      </section>

      {SHOW_REFERRAL_SECTION && (
        <section className="mx-4 rounded-[var(--radius-card)] bg-neutral-50 px-5 py-8 text-center">
          <UserGroupIcon className="mx-auto mb-3 h-10 w-10 text-brand-navy" />
          <h2 className="text-xl font-bold text-neutral-900">Earn credits by inviting friends</h2>
          <p className="mt-2 text-sm text-neutral-500">
            Share SwapCommunity with friends and get credits toward your next pick-up.
          </p>
        </section>
      )}
    </div>
  );
}
