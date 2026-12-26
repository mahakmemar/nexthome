import type { Metadata } from "next";
import { SEO_ORIGIN } from "@/lib/seo";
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
import { canSayOnTheWay, isSlotInPast, onTheWayWindow, parseSlots, slotLabel, sortSlots } from "@/lib/slots";
import { getRules } from "@/lib/rules";
import { ArrowRightIcon, ArrowUpRightIcon, CalendarDaysIcon, CheckIcon, PlayCircleIcon } from "@heroicons/react/24/outline";
import { currentTime } from "@/lib/now";
import { TagMark } from "@/components/TagMark";
import { adForViewer, approximatePickupPoint, PICKUP_AREA_GRID } from "@/lib/pickup-privacy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: `${SEO_ORIGIN}/` } };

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

  const now = currentTime();
  function pickupPreview(ad: typeof shown[number]["ad"]) {
    const slot = ad.status === "CLAIMED" ? ad.claimedSlot : sortSlots(parseSlots(ad.timeSlots)).find(value => !isSlotInPast(value, now));
    return slot ? slotLabel(slot, now) : undefined;
  }

  return (
    <div className="px-4 pb-8 desktop:px-8">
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
      <div className="flex items-center gap-2 border-b border-brand-border py-5 pr-20 min-[430px]:pr-0 desktop:hidden">
        <TagMark className="h-7 w-7 shrink-0 text-brand-navy [--tag-hole:#ffffff]" />
        <span className="font-display text-xl font-extrabold tracking-tight text-brand-navy">SwapCommunity</span>
      </div>
      <header data-testid="home-header" className="grid items-center gap-5 pb-[30px] pt-[34px] desktop:grid-cols-[1fr_1.05fr] desktop:gap-12">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-[0.12em] text-brand-green uppercase">Good things, right next door.</p>
          <h1 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-brand-navy desktop:text-5xl">You list it.<br />They book it.<br /><span className="text-brand-green">Pickup made easy.</span></h1>
          <p className="mt-4 max-w-lg text-xs leading-[1.7] text-neutral-600 desktop:text-sm">Sell, give away, or find your next favourite. Less messaging. Less chasing.</p>
          <a data-observe="HomeHeader" data-observe-target="HomeHeader.promo.3" href="/promo.html" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-border px-4 py-2 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-tint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-navy">
            <PlayCircleIcon aria-hidden="true" className="h-5 w-5 shrink-0" />
            Watch how it works
          </a>
          {viewer ? <p className="mt-4 text-sm font-semibold text-brand-navy">Hello {viewer.name}</p> : <p data-testid="home-auth-links" className="mt-4 text-sm">
            <Link data-observe="navigation" data-observe-target="navigation.navigate.12" href="/login" className="inline-flex min-h-11 items-center font-semibold text-brand-navy underline underline-offset-4">Log in or sign up</Link>
          </p>}
        </div>
        <div className="grid min-w-0 gap-3 app:grid-cols-2 app:gap-2 desktop:w-full desktop:max-w-sm desktop:justify-self-end desktop:gap-2.5">
          <Link data-observe="HomeHeader" data-observe-target="HomeHeader.post.1" href="/post" aria-label="For sellers: post an ad" className="flex min-w-0 items-center gap-3 rounded-[13px] border border-[#d7e3d0] bg-[#edf4e7] px-4 py-[13px] text-brand-navy transition-colors hover:border-[#9cb9ab] app:flex-col app:items-start app:gap-0 app:px-3 app:py-3 desktop:px-3.5 desktop:py-3">
            <span aria-hidden="true" className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-full bg-white/65 app:hidden desktop:h-7 desktop:w-7"><ArrowUpRightIcon className="h-4 w-4" /></span>
            <div className="min-w-0">
              <h2 className="inline-flex rounded-full border border-[#b9ceaa] bg-[#dcebcf] px-2.5 py-0.5 text-xs font-bold tracking-[0.11em] text-brand-green">SELLERS</h2>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[#527063] desktop:space-y-0 desktop:text-sm desktop:leading-5">
                <li>Post your item.</li>
                <li>Set pickup times.</li>
                <li>Let buyers book.</li>
              </ol>
            </div>
            <ArrowRightIcon aria-hidden="true" className="ml-auto hidden h-4 w-4 shrink-0 desktop:block" />
          </Link>
          <Link data-observe="HomeHeader" data-observe-target="HomeHeader.browse.2" href="/ads" aria-label="For buyers: browse ads" className="flex min-w-0 items-center gap-3 rounded-[13px] border border-[#d1e4df] bg-[#edf6f4] px-4 py-[13px] text-brand-navy transition-colors hover:border-[#9cb9ab] app:flex-col app:items-start app:gap-0 app:px-3 app:py-3 desktop:px-3.5 desktop:py-3">
            <span aria-hidden="true" className="flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-full bg-white/65 app:hidden desktop:h-7 desktop:w-7"><CheckIcon className="h-4 w-4" /></span>
            <div className="min-w-0">
              <h2 className="inline-flex rounded-full border border-[#afd2ca] bg-[#d7eee7] px-2.5 py-0.5 text-xs font-bold tracking-[0.11em] text-brand-navy">BUYERS</h2>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[#527063] desktop:space-y-0 desktop:text-sm desktop:leading-5">
                <li>Find an item.</li>
                <li>Book a pickup time.</li>
                <li>Pick it up.</li>
              </ol>
            </div>
            <ArrowRightIcon aria-hidden="true" className="ml-auto hidden h-4 w-4 shrink-0 desktop:block" />
          </Link>
        </div>
      </header>

      <div className="mb-7 rounded-2xl border border-brand-border bg-background p-2.5">
        <LocationSearch key={area?.place ?? "all"} initialPlace={area?.place} compact />
      </div>

      <section id="finds" className="scroll-mt-20">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div><h2 className="text-2xl font-bold text-brand-navy">{sectionTitle}</h2><p className="mt-1 text-sm text-neutral-600">Pick a time. Skip the back-and-forth.</p></div>
          <span className="pt-1 text-xs text-neutral-500">{shown.length}{shown.length === 30 ? "+" : ""} {shown.length === 1 ? "ad" : "ads"}</span>
        </div>
        {area && <p className="mb-4 text-xs leading-relaxed text-neutral-600">Within {NEARBY_KM} km, nearest first. Distances are approximate. <Link data-observe="navigation" data-observe-target="navigation.navigate.13" href="/" className="font-semibold text-brand-blue underline">Show all ads</Link></p>}
        {shown.some(({ ad }) => ad.status === "CLAIMED") && <BookedAdsNotice />}
        <div role="region" aria-label={sectionTitle} className="grid grid-cols-2 gap-x-3 gap-y-6 desktop:grid-cols-3 desktop:gap-x-5 desktop:xl:grid-cols-4">
          {shown.map(({ ad, km }) => <AdCard key={ad.id} ad={adForViewer(ad, null)} variant="browse" pickupTime={pickupPreview(ad)} note={[ad.status === "CLAIMED" ? "Booked · awaiting pick-up" : null, km !== null ? `About ${formatDistance(km)}` : null].filter(Boolean).join(" · ") || undefined} />)}
          {shown.length === 0 && <div className="col-span-full rounded-xl bg-background p-5 text-sm leading-relaxed text-neutral-600">
            {area ? <>No ads within {NEARBY_KM} km of {area.place}. <Link data-observe="navigation" data-observe-target="navigation.navigate.14" href="/" className="font-semibold text-brand-blue underline">Show all ads</Link></> : "No ads yet — be the first to post one."}
          </div>}
        </div>
      </section>

      <div className="my-8 flex items-start gap-3 rounded-xl bg-[#eaf1e6] px-5 py-4 text-sm leading-relaxed text-[#45624b]">
        <CalendarDaysIcon aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0" />
        <p><strong className="mr-1 text-[#224e40]">Your time. Your pickup.</strong> Skip the back-and-forth and give your stuff away on your schedule.</p>
      </div>

      {viewer && <section className="mb-8">
        <h2 className="mb-4 text-xl font-bold text-brand-navy">Ads you have booked to pick up</h2>
        <HorizontalScroller label="Ads you have booked to pick up">
          {booked.map(ad => <AdCard key={ad.id} ad={adForViewer(ad, null)} className="w-44 snap-start desktop:w-full" note={ad.claimedSlot ? slotLabel(ad.claimedSlot) : undefined} />)}
          {booked.length === 0 && <p className="text-sm text-neutral-600">You haven&apos;t booked any ads to pick up yet.</p>}
        </HorizontalScroller>
      </section>}

      <section aria-label="Already picked up" className="border-t border-brand-border pt-7">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div><p className="text-[10px] font-bold tracking-widest text-brand-green uppercase">Good things keep going</p><h2 className="mt-2 text-2xl font-bold text-brand-navy">Already found a new home.</h2></div>
          <span className="mt-6 inline-flex shrink-0 items-center gap-1 text-xs text-brand-green"><CheckIcon aria-hidden="true" className="h-4 w-4" />Picked up</span>
        </div>
        <p className="mb-4 text-sm text-neutral-600">These items have found a new home and are no longer available for pickup.</p>
        <div className="grid gap-3 desktop:grid-cols-2">
          {completed.map(ad => <AdCard key={ad.id} ad={adForViewer(ad, null)} variant="picked-up" />)}
          {completed.length === 0 && <p className="text-sm text-neutral-600">{area ? `No completed pickups near ${area.place} yet.` : "No completed pickups yet."}</p>}
        </div>
      </section>
      <p className="mt-8 border-t border-brand-border pt-5 font-display text-sm font-semibold text-brand-green">Good things, right next door.</p>
    </div>
  );
}
