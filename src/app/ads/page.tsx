import Link from "next/link";
import { db } from "@/lib/db";
import { AdCard } from "@/components/AdCard";
import { releaseMissedPickups } from "@/lib/auto-release";
import { BookedAdsNotice } from "@/components/BookedAdsNotice";
import { LocationSearch } from "@/components/LocationSearch";
import { adForViewer, approximatePickupPoint, PICKUP_AREA_GRID } from "@/lib/pickup-privacy";
import { NEARBY_KM, boundingBox, formatDistance, haversineDistanceKm, parseSearchArea } from "@/lib/geo";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import type { Metadata } from "next";
import { SEO_ORIGIN } from "@/lib/seo";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Browse Local Items for Sale or Free | SwapCommunity",
  description: "Find local items for sale or free and book an available pickup time on SwapCommunity.",
  alternates: { canonical: `${SEO_ORIGIN}/ads` },
};

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ lat?: string; lon?: string; place?: string; q?: string }> }) {
  const params = await searchParams;
  const area = parseSearchArea(params);
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const filters: Prisma.AdWhereInput = { AND: [
    ...(query ? [{ OR: [{ title: { contains: query } }, { description: { contains: query } }] }] : []),
  ] };
  const browseParams: Record<string, string> = query ? { q: query } : {};
  const areaParams: Record<string, string> = area ? { lat: String(area.latitude), lon: String(area.longitude), place: area.place } : {};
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
      <div className="grid min-w-0 gap-2 mb-7 rounded-2xl border border-brand-border bg-background p-2.5 desktop:grid-cols-[minmax(240px,0.8fr)_1.2fr]">
        <LocationSearch key={`${area?.place ?? "all"}:${query}`} initialPlace={area?.place} compact browseParams={browseParams} basePath="/ads" />
        <form data-observe="HomeBrowse" data-observe-target="HomeBrowse.search.1" key={query} action="/ads" method="get" role="search" aria-label="Find items" className="flex min-w-0 items-center gap-2 px-2">
          {Object.entries(areaParams).map(([name, value]) => <input data-observe="HomeBrowse" data-observe-target="HomeBrowse.query.2" key={name} type="hidden" name={name} value={value} />)}
          <MagnifyingGlassIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-500" />
          <input data-observe="HomeBrowse" data-observe-target="HomeBrowse.query.2" type="search" name="q" aria-label="Search ads" defaultValue={query} maxLength={80} placeholder="What are you looking for?" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-foreground outline-none placeholder:text-neutral-500" />
          <button data-observe="HomeBrowse" data-observe-target="HomeBrowse.submit.4" type="submit" className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-bold text-brand-navy hover:bg-brand-tint">Search</button>
        </form>
      </div>

      {area && <p className="mb-4 text-sm text-neutral-600">Ads near {area.place}. Within {NEARBY_KM} km, nearest first. Distances are approximate.</p>}
      {query && <p className="mb-4 text-sm text-neutral-600">{`Search: “${query}”`} <Link data-observe="HomeBrowse" data-observe-target="HomeBrowse.clear.5" href={clearFilters} className="ml-2 font-semibold text-brand-navy underline">Clear filters</Link></p>}
      {ads.some(({ ad }) => ad.status === "CLAIMED") && <BookedAdsNotice />}
      <div role="region" aria-label="Ad results" className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
        {ads.map(({ ad, km }) => <AdCard key={ad.id} ad={adForViewer(ad, null)} className="w-full" note={[ad.status === "CLAIMED" ? "Booked · awaiting pick-up" : null, km !== null ? `About ${formatDistance(km)}` : null].filter(Boolean).join(" · ") || undefined} />)}
      </div>
      {ads.length === 0 && <p className="mt-4 text-sm text-neutral-500">{query ? "No ads match these filters." : area ? `No ads within ${NEARBY_KM} km of ${area.place}.` : "No ads right now."}</p>}
    </div>
  );
}
