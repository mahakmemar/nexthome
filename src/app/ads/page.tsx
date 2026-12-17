import Link from "next/link";
import { db } from "@/lib/db";
import { AdCard } from "@/components/AdCard";
import { releaseMissedPickups } from "@/lib/auto-release";
import { BookedAdsNotice } from "@/components/BookedAdsNotice";
import { LocationSearch } from "@/components/LocationSearch";
import { adForViewer, approximatePickupPoint, PICKUP_AREA_GRID } from "@/lib/pickup-privacy";
import { NEARBY_KM, boundingBox, formatDistance, haversineDistanceKm, parseSearchArea } from "@/lib/geo";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { CATEGORIES } from "@/lib/types";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";
const ITEM_CATEGORIES = CATEGORIES.find(category => category.key === "GIVE_AWAY")!.subTypes;

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ lat?: string; lon?: string; place?: string; q?: string; category?: string }> }) {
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
    return next ? `/ads?${next}` : "/ads";
  };
  const clearFilters = Object.keys(areaParams).length ? `/ads?${new URLSearchParams(areaParams)}` : "/ads";
  await releaseMissedPickups();
  const box = area ? boundingBox(area.latitude, area.longitude, NEARBY_KM) : null;
  const candidates = await db.ad.findMany({
    where: { ...filters, status: { in: ["ACTIVE", "CLAIMED"] }, isPaused: false, ...(box ? {
      latitude: { gte: box.minLat - PICKUP_AREA_GRID / 2, lte: box.maxLat + PICKUP_AREA_GRID / 2 },
      longitude: { gte: box.minLon - PICKUP_AREA_GRID / 2, lte: box.maxLon + PICKUP_AREA_GRID / 2 },
    } : {}) },
    orderBy: { createdAt: "desc" },
  });
  const ads = area ? candidates.flatMap(ad => {
    const point = approximatePickupPoint(ad);
    const km = point ? haversineDistanceKm(area.latitude, area.longitude, point.latitude, point.longitude) : null;
    return km !== null && km <= NEARBY_KM ? [{ ad, km }] : [];
  }).sort((a, b) => a.km - b.km) : candidates.map(ad => ({ ad, km: null }));

  return (
    <div className="px-4 py-5 desktop:px-8 desktop:py-8">
      <h1 className="mb-4 text-2xl font-bold text-neutral-900">All ads</h1>
      <div className="grid min-w-0 gap-2 rounded-2xl border border-brand-border bg-background p-2.5 desktop:grid-cols-[minmax(240px,0.8fr)_1.2fr]">
        <LocationSearch key={`${area?.place ?? "all"}:${query}:${category}`} initialPlace={area?.place} compact browseParams={browseParams} basePath="/ads" />
        <form data-observe="HomeBrowse" data-observe-target="HomeBrowse.search.1" key={query} action="/ads" method="get" role="search" aria-label="Find items" className="flex min-w-0 items-center gap-2 px-2">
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

      {area && <p className="mb-4 text-sm text-neutral-600">Ads near {area.place}. Within {NEARBY_KM} km, nearest first. Distances are approximate.</p>}
      {(query || category) && <p className="mb-4 text-sm text-neutral-600">{query ? `Search: “${query}”` : category} <Link data-observe="HomeBrowse" data-observe-target="HomeBrowse.clear.5" href={clearFilters} className="ml-2 font-semibold text-brand-navy underline">Clear filters</Link></p>}
      {ads.some(({ ad }) => ad.status === "CLAIMED") && <BookedAdsNotice />}
      <div role="region" aria-label="Ad results" className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
        {ads.map(({ ad, km }) => <AdCard key={ad.id} ad={adForViewer(ad, null)} className="w-full" note={[ad.status === "CLAIMED" ? "Booked · awaiting pick-up" : null, km !== null ? `About ${formatDistance(km)}` : null].filter(Boolean).join(" · ") || undefined} />)}
      </div>
      {ads.length === 0 && <p className="mt-4 text-sm text-neutral-500">{query || category ? "No ads match these filters." : area ? `No ads within ${NEARBY_KM} km of ${area.place}.` : "No ads right now."}</p>}
    </div>
  );
}
