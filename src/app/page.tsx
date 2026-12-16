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
import { ArrowPathIcon, CalendarDaysIcon, CheckIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import type { Prisma } from "@/generated/prisma/client";
import { currentTime } from "@/lib/now";
import { CATEGORIES } from "@/lib/types";
import { TagMark } from "@/components/TagMark";
import { adForViewer, approximatePickupPoint, PICKUP_AREA_GRID } from "@/lib/pickup-privacy";

export const dynamic = "force-dynamic";

const ITEM_CATEGORIES = CATEGORIES.find(category => category.key === "GIVE_AWAY")!.subTypes;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ lat?: string; lon?: string; place?: string; q?: string; category?: string }>;
}) {
  // A place picked in the search box arrives as ?lat=&lon=&place=. With one, show only
  // ads within NEARBY_KM of it, nearest first. Without one, show the newest ads.
  const params = await searchParams;
  const area = parseSearchArea(params);
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const category = typeof params.category === "string" && ITEM_CATEGORIES.some(value => value === params.category) ? params.category : "";
  const filters: Prisma.AdWhereInput = { AND: [
    ...(query ? [{ OR: [{ title: { contains: query } }, { description: { contains: query } }] }] : []),
    ...(category === "Other items" ? [{ OR: [{ subCategory: category }, { subCategory: null }] }] : category ? [{ subCategory: category }] : []),
  ] };
  const browseParams: Record<string, string> = { ...(query ? { q: query } : {}), ...(category ? { category } : {}) };
  const areaParams: Record<string, string> = area ? { lat: String(area.latitude), lon: String(area.longitude), place: area.place } : {};
  const categoryLink = (value: string) => {
    const next = new URLSearchParams({ ...areaParams, ...(query ? { q: query } : {}), ...(value ? { category: value } : {}) }).toString();
    return next ? `/?${next}#finds` : "/#finds";
  };
  const clearFilters = Object.keys(areaParams).length ? `/?${new URLSearchParams(areaParams)}#finds` : "/#finds";
  // Put missed pick-ups back up before listing, so released ads show as available.
  await releaseMissedPickups();
  let shown: { ad: Awaited<ReturnType<typeof db.ad.findMany>>[number]; km: number | null }[];
  if (area) {
    const box = boundingBox(area.latitude, area.longitude, NEARBY_KM);
    const candidates = await db.ad.findMany({
      where: {
        ...filters,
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
      where: { ...filters, status: { in: ["ACTIVE", "CLAIMED"] }, isPaused: false },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    shown = newest.map((ad) => ({ ad, km: null }));
  }
  const completedBox = area ? boundingBox(area.latitude, area.longitude, NEARBY_KM) : null;
  const completedCandidates = await db.ad.findMany({
    where: { ...filters, status: "COMPLETED", isPaused: false, ...(completedBox ? {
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
      <header className="flex items-center justify-between gap-8 pb-7 pt-8 desktop:pb-9 desktop:pt-11">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-[0.14em] text-brand-green uppercase">Your next good find is close by</p>
          <h1 className="mt-3 font-display text-[clamp(2rem,10vw,2.6rem)] desktop:text-[3.5rem] font-bold leading-[1.05] tracking-tight text-brand-navy">Someone’s extra.<br />Your next <span className="text-brand-green">favourite.</span></h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-neutral-600 desktop:text-base">Good things, right next door. Find something you love, choose a pickup time, and make it yours.</p>
          {viewer ? <p className="mt-4 text-sm font-semibold text-brand-navy">Hello {viewer.name}</p> : <p data-testid="home-auth-links" className="mt-4 text-sm">
            <Link data-observe="navigation" data-observe-target="navigation.navigate.12" href="/login" className="inline-flex min-h-11 items-center font-semibold text-brand-navy underline underline-offset-4">Log in or sign up</Link>
          </p>}
        </div>
        <div aria-hidden="true" className="mr-4 hidden min-w-48 rotate-3 flex-col items-center rounded-t-[6rem] rounded-b-2xl bg-[#e6efdf] px-8 py-7 text-center text-[#38604a] desktop:flex">
          <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[#b4cfad]"><ArrowPathIcon className="h-5 w-5" /></span>
          <p className="font-display text-2xl font-bold leading-tight">A new home.<br />A little less waste.</p>
          <p className="mt-3 text-xs leading-relaxed">Small handoffs.<br />Good things for everyone.</p>
        </div>
      </header>

      <div className="grid min-w-0 gap-2 rounded-2xl border border-brand-border bg-background p-2.5 desktop:grid-cols-[minmax(240px,0.8fr)_1.2fr]">
        <LocationSearch key={`${area?.place ?? "all"}:${query}:${category}`} initialPlace={area?.place} compact browseParams={browseParams} />
        <form data-observe="HomeBrowse" data-observe-target="HomeBrowse.search.1" key={query} action="/" method="get" role="search" aria-label="Find items" className="flex min-w-0 items-center gap-2 px-2">
          {Object.entries(areaParams).map(([name, value]) => <input data-observe="HomeBrowse" data-observe-target="HomeBrowse.query.2" key={name} type="hidden" name={name} value={value} />)}
          {category && <input data-observe="HomeBrowse" data-observe-target="HomeBrowse.query.2" type="hidden" name="category" value={category} />}
          <MagnifyingGlassIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-500" />
          <input data-observe="HomeBrowse" data-observe-target="HomeBrowse.query.2" type="search" name="q" aria-label="Search ads" defaultValue={query} maxLength={80} placeholder="What are you looking for?" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-foreground outline-none placeholder:text-neutral-500" />
          <button data-observe="HomeBrowse" data-observe-target="HomeBrowse.submit.4" type="submit" className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-bold text-brand-navy hover:bg-brand-tint">Search</button>
        </form>
      </div>
      <nav aria-label="Item categories" className="mb-7 mt-4 flex flex-wrap gap-2">
        {["", ...ITEM_CATEGORIES].map(value => <Link data-observe="HomeBrowse" data-observe-target="HomeBrowse.category.3" key={value} href={categoryLink(value)} aria-current={category === value ? "true" : undefined} className={`inline-flex min-h-10 items-center rounded-full border px-3 py-2 text-xs font-semibold ${category === value ? "border-brand-navy bg-brand-navy text-white" : "border-brand-border bg-white text-neutral-600 hover:bg-background"}`}>{value || "All items"}</Link>)}
      </nav>

      <section id="finds" className="scroll-mt-20">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div><h2 className="text-2xl font-bold text-brand-navy">{sectionTitle}</h2><p className="mt-1 text-sm text-neutral-600">Pick a time. Skip the back-and-forth.</p></div>
          <span className="pt-1 text-xs text-neutral-500">{shown.length}{shown.length === 30 ? "+" : ""} {shown.length === 1 ? "ad" : "ads"}</span>
        </div>
        {area && <p className="mb-4 text-xs leading-relaxed text-neutral-600">Within {NEARBY_KM} km, nearest first. Distances are approximate. <Link data-observe="navigation" data-observe-target="navigation.navigate.13" href={Object.keys(browseParams).length ? `/?${new URLSearchParams(browseParams)}` : "/"} className="font-semibold text-brand-blue underline">Show all ads</Link></p>}
        {(query || category) && <p className="mb-4 text-sm text-neutral-600">{query ? `Search: “${query}”` : category} <Link data-observe="HomeBrowse" data-observe-target="HomeBrowse.clear.5" href={clearFilters} className="ml-2 font-semibold text-brand-navy underline underline-offset-2">Clear filters</Link></p>}
        {shown.some(({ ad }) => ad.status === "CLAIMED") && <BookedAdsNotice />}
        <div role="region" aria-label={sectionTitle} className="grid grid-cols-2 gap-x-3 gap-y-6 desktop:grid-cols-3 desktop:gap-x-5 desktop:xl:grid-cols-4">
          {shown.map(({ ad, km }) => <AdCard key={ad.id} ad={adForViewer(ad, null)} variant="browse" pickupTime={pickupPreview(ad)} note={[ad.status === "CLAIMED" ? "Booked · awaiting pick-up" : null, km !== null ? `About ${formatDistance(km)}` : null].filter(Boolean).join(" · ") || undefined} />)}
          {shown.length === 0 && <div className="col-span-full rounded-xl bg-background p-5 text-sm leading-relaxed text-neutral-600">
            {query || category ? <>No ads match these filters. <Link data-observe="HomeBrowse" data-observe-target="HomeBrowse.clear.5" href={clearFilters} className="font-semibold text-brand-navy underline">Clear filters</Link></> : area ? <>No ads within {NEARBY_KM} km of {area.place}. <Link data-observe="navigation" data-observe-target="navigation.navigate.14" href="/" className="font-semibold text-brand-blue underline">Show all ads</Link></> : "No ads yet — be the first to post one."}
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
          {completed.length === 0 && <p className="text-sm text-neutral-600">{query || category ? "No completed pickups match these filters." : area ? `No completed pickups near ${area.place} yet.` : "No completed pickups yet."}</p>}
        </div>
      </section>
      <p className="mt-8 border-t border-brand-border pt-5 font-display text-sm font-semibold text-brand-green">Good things, right next door.</p>
    </div>
  );
}
