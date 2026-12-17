import { GuestWelcomeDashboard } from "@/components/GuestWelcomeDashboard";
import { PickupFunnelDashboard, pickupFunnelDays } from "@/components/PickupFunnelDashboard";
import { slotLabel } from "@/lib/slots";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { currentMs } from "@/lib/now";
import { Suspense } from "react";
import { GoogleAnalyticsDashboard } from "@/components/GoogleAnalyticsDashboard";
import { analyticsDays } from "@/lib/google-analytics";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin dashboard | SwapCommunity", robots: { index: false, follow: false } };
const PAGE_SIZE = 25;
const statusLabels = { ACTIVE: "Available", CLAIMED: "Booked", COMPLETED: "Completed" };
const cell = "border-t border-brand-border px-4 py-3 text-left align-top";
const heading = "px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-neutral-600";

function pageNumber(raw?: string) {
  return raw && /^\d{1,6}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
}
function date(value: Date | null) {
  return value ? <time dateTime={value.toISOString()}>{value.toLocaleString("en-CA", { timeZone: "America/Vancouver", dateStyle: "medium", timeStyle: "short" })}</time> : "No recorded sign-in";
}

export default async function AdminPage({ searchParams }: {
  searchParams: Promise<{ q?: string; poster?: string; browser?: string; usersPage?: string; adsPage?: string; browsersPage?: string; analyticsDays?: string; funnelDays?: string; journeysPage?: string; guestLinksPage?: string }>;
}) {
  const admin = await getSessionUser();
  if (!admin) redirect("/login?next=/admin");
  if (!admin.isAdmin) notFound();

  const params = await searchParams;
  const days = analyticsDays(params.analyticsDays);
  const q = (params.q ?? "").trim().slice(0, 200);
  const poster = (params.poster ?? "").slice(0, 128);
  const browser = /^[a-f0-9]{64}$/.test(params.browser ?? "") ? params.browser! : "";
  const userWhere = q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {};
  const adWhere = {
    ...(poster ? { posterId: poster } : {}),
    ...(browser ? { views: { some: { userId: null, visitorKey: browser } } } : {}),
    ...(q ? { OR: [{ title: { contains: q } }, { poster: { name: { contains: q } } }, { poster: { email: { contains: q } } }] } : {}),
  };
  const [totalUsers, signedIn, signedInToday, totalAds, statuses, views, audience, userCount, adCount, selectedPoster] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { lastLoginAt: { not: null } } }),
    db.user.count({ where: { lastLoginAt: { gte: new Date(currentMs() - 24 * 60 * 60 * 1000) } } }),
    db.ad.count(),
    db.ad.groupBy({ by: ["status", "isPaused"], _count: true }),
    db.adView.aggregate({ _sum: { views: true } }),
    db.$queryRaw<{ accounts: bigint; guests: bigint }[]>`SELECT COUNT(DISTINCT "userId") AS accounts, COUNT(DISTINCT CASE WHEN "userId" IS NULL THEN "visitorKey" END) AS guests FROM "AdView"`,
    db.user.count({ where: userWhere }),
    db.ad.count({ where: adWhere }),
    poster ? db.user.findUnique({ where: { id: poster }, select: { name: true } }) : null,
  ]);
  const usersPage = Math.min(pageNumber(params.usersPage), Math.max(1, Math.ceil(userCount / PAGE_SIZE)));
  const adsPage = Math.min(pageNumber(params.adsPage), Math.max(1, Math.ceil(adCount / PAGE_SIZE)));
  const guestCount = Number(audience[0]?.guests ?? 0);
  const browsersPage = Math.min(pageNumber(params.browsersPage), Math.max(1, Math.ceil(guestCount / PAGE_SIZE)));
  const [users, ads, browsers] = await Promise.all([
    db.user.findMany({ where: userWhere, select: {
      id: true, name: true, email: true, createdAt: true, lastLoginAt: true, loginCount: true,
      _count: { select: { postedAds: true } },
    }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (usersPage - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.ad.findMany({ where: adWhere, select: {
      id: true, title: true, status: true, isPaused: true, createdAt: true, claimedSlot: true,
      claimedBy: { select: { name: true, email: true } },
      poster: { select: { id: true, name: true, email: true } },
    }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (adsPage - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.adView.groupBy({
      by: ["visitorKey"], where: { userId: null }, _count: true,
      _min: { firstSeenAt: true }, _max: { lastSeenAt: true },
      orderBy: [{ _max: { lastSeenAt: "desc" } }, { visitorKey: "asc" }],
      skip: (browsersPage - 1) * PAGE_SIZE, take: PAGE_SIZE,
    }),
  ]);
  const adViews = ads.length ? await db.adView.groupBy({
    by: ["adId"], where: { adId: { in: ads.map(ad => ad.id) } }, _sum: { views: true }, _count: true,
  }) : [];
  const accountViews = ads.length ? await db.adView.groupBy({
    by: ["adId"], where: { adId: { in: ads.map(ad => ad.id) }, userId: { not: null } }, _count: true,
  }) : [];
  const metrics = [
    { label: "Total users", value: totalUsers },
    { label: "Users with a recorded sign-in", value: signedIn },
    { label: "Users signed in in the last 24 hours", value: signedInToday },
    { label: "Total ads", value: totalAds },
    { label: "Ad views", value: views._sum.views ?? 0 },
    { label: "Signed-in ad viewers", value: Number(audience[0]?.accounts ?? 0) },
    { label: "Unique guest browsers viewing ads", value: guestCount },
  ];
  function href(changes: Record<string, string>, anchor: string) {
    const query = new URLSearchParams({ ...(q ? { q } : {}), ...(poster ? { poster } : {}), ...(browser ? { browser } : {}), usersPage: String(usersPage), adsPage: String(adsPage), browsersPage: String(browsersPage), analyticsDays: String(days), funnelDays: String(pickupFunnelDays(params.funnelDays)), journeysPage: params.journeysPage ?? "1", guestLinksPage: params.guestLinksPage ?? "1", ...changes });
    return `/admin?${query}#${anchor}`;
  }
  function pager(kind: "usersPage" | "adsPage" | "browsersPage", page: number, count: number, anchor: string) {
    const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
    return <nav aria-label={`${anchor} pages`} className="flex items-center justify-between gap-3 border-t border-brand-border px-4 py-3 text-sm">
      {page > 1 ? <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({ [kind]: String(page - 1) }, anchor)} className="text-brand-blue underline">Previous</Link> : <span />}
      <span>Page {page} of {pages} · {count} {anchor}</span>
      {page < pages ? <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({ [kind]: String(page + 1) }, anchor)} className="text-brand-blue underline">Next</Link> : <span />}
    </nav>;
  }

  return <main className="space-y-7 px-4 py-6 pb-28 desktop:px-8 desktop:pb-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm font-semibold text-neutral-500">SwapCommunity</p><h1 className="text-3xl font-bold">Admin dashboard</h1></div>
      <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({}, "google-analytics")} className="rounded-[var(--radius-btn)] border border-brand-border px-4 py-2 text-sm font-semibold">Refresh dashboard</Link>
    </div>
    <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href="/admin/welcome" className="inline-block rounded-xl bg-brand-navy px-5 py-3 font-bold text-white">Prepare welcome ads</Link>
    <GuestWelcomeDashboard params={params} />
    <section id="google-analytics" aria-labelledby="google-analytics-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="google-analytics-heading" className="text-xl font-bold">Google Analytics</h2><p className="mt-1 text-sm text-neutral-600">Website traffic and audience</p></div>
        <nav aria-label="Google Analytics date range" className="flex gap-2">{([7, 30, 90] as const).map(value => <Link key={value} href={href({ analyticsDays: String(value) }, "google-analytics")} aria-current={days === value ? "page" : undefined} data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" className={`rounded-[var(--radius-btn)] border px-3 py-2 text-sm font-semibold ${days === value ? "border-brand-navy bg-brand-navy text-white" : "border-brand-border bg-white"}`}>{value} days</Link>)}</nav>
      </div>
      <Suspense key={days} fallback={<p role="status" className="py-4 text-sm text-neutral-500">Loading Google Analytics…</p>}><GoogleAnalyticsDashboard days={days} /></Suspense>
    </section>
    <PickupFunnelDashboard days={pickupFunnelDays(params.funnelDays)} rawPage={params.journeysPage} params={params} />
    <h2 className="text-xl font-bold">Community activity</h2>
    <dl className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
      {metrics.map(metric => <div key={metric.label} className="rounded-[var(--radius-card)] border border-brand-border bg-white p-4">
        <dt className="text-sm text-neutral-600">{metric.label}</dt><dd className="mt-2 font-display text-3xl font-extrabold text-brand-navy">{metric.value.toLocaleString("en-CA")}</dd>
      </div>)}
    </dl>
    <p className="text-sm text-neutral-600">{statuses.map(status => `${status._count} ${status.isPaused ? "paused" : statusLabels[status.status].toLowerCase()}`).join(" · ") || "No ads posted yet."}</p>
    <div className="rounded-[var(--radius-card)] bg-brand-navy/5 p-4 text-sm leading-relaxed text-neutral-700">
      Sign-in and view history begins when tracking was enabled; earlier activity is unavailable. Sign-ins include account creation, email login and social login. This does not measure how many people are online right now.
      A guest browser counts once per ad: reopening, refreshing or viewing the same ad in another tab does not add views. Ad views also include repeat signed-in visits; the signed-in viewers column counts each account once per ad across devices. Sellers viewing their own ads are excluded. The unique guest total counts each browser once across all ads. Clearing cookies or changing browsers can count the same person again. Times are shown in Vancouver time.
    </div>
    <form data-observe="AdminDashboard" data-observe-target="AdminDashboard.search.2" action="/admin" className="flex flex-wrap items-end gap-3">
      <input data-observe="AdminDashboard" data-observe-target="AdminDashboard.filter.5" type="hidden" name="analyticsDays" value={days} />
      <input data-observe="AdminDashboard" data-observe-target="AdminDashboard.filter.5" type="hidden" name="funnelDays" value={pickupFunnelDays(params.funnelDays)} />
      <div className="min-w-0 flex-1"><label htmlFor="admin-search" className="mb-1 block text-sm font-semibold">Search users or ads</label>
        <input data-observe="AdminDashboard" data-observe-target="AdminDashboard.query.3" id="admin-search" name="q" defaultValue={q} placeholder="Name, email or ad title" className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-3 py-3 text-sm" /></div>
      {poster && <input data-observe="AdminDashboard" data-observe-target="AdminDashboard.filter.5" type="hidden" name="poster" value={poster} />}
      {browser && <input data-observe="AdminDashboard" data-observe-target="AdminDashboard.filter.5" type="hidden" name="browser" value={browser} />}
      <button data-observe="AdminDashboard" data-observe-target="AdminDashboard.submit.4" className="rounded-[var(--radius-btn)] bg-brand-navy px-5 py-3 text-sm font-bold text-white">Search</button>
      {(q || poster || browser) && <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href="/admin" className="px-2 py-3 text-sm text-brand-blue underline">Clear filters</Link>}
    </form>
    <section id="users" aria-labelledby="users-heading">
      <h2 id="users-heading" className="mb-3 text-xl font-bold">Users and their ads</h2>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <caption className="sr-only">Users, posted ads and sign-in activity</caption>
          <thead className="bg-neutral-50"><tr>{["User", "Ads posted", "Sign-ins", "Last sign-in", "Joined"].map(label => <th key={label} scope="col" className={heading}>{label}</th>)}</tr></thead>
          <tbody>{users.map(user => <tr key={user.id}>
            <th scope="row" className={`${cell} font-medium`}><span className="block font-semibold">{user.name}</span><span className="break-all text-xs font-normal text-neutral-500">{user.email ?? "Social account · no email"}</span></th>
            <td className={cell}><Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({ poster: user.id, browser: "", adsPage: "1" }, "ads")} className="whitespace-nowrap font-semibold text-brand-blue underline" aria-label={`View ${user._count.postedAds} ads by ${user.name}`}>{user._count.postedAds} ads</Link></td>
            <td className={cell}>{user.loginCount}</td><td className={cell}>{date(user.lastLoginAt)}</td><td className={cell}>{date(user.createdAt)}</td>
          </tr>)}</tbody>
        </table>{users.length === 0 && <p className="p-4 text-sm text-neutral-500">No matching users.</p>}</div>
        {pager("usersPage", usersPage, userCount, "users")}
      </div>
    </section>
    <section id="ads" aria-labelledby="ads-heading">
      <h2 id="ads-heading" className="mb-3 text-xl font-bold">{browser ? "Ads viewed by guest browser" : poster ? `Ads by ${selectedPoster?.name ?? "selected user"}` : "Posted ads"}</h2>
      {browser && <p className="mb-3 break-all text-sm text-neutral-600">Browser fingerprint: <code>{browser}</code></p>}
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <caption className="sr-only">Ads, their owners and audience</caption>
          <thead className="bg-neutral-50"><tr>{["Ad", "Posted by", "Status", "Views", "Signed-in viewers", "Unique guest browsers", "Posted", "Pickup user", "Pickup time"].map(label => <th key={label} scope="col" className={heading}>{label}</th>)}</tr></thead>
          <tbody>{ads.map(ad => {
            const counts = adViews.find(view => view.adId === ad.id);
            const accounts = accountViews.find(view => view.adId === ad.id)?._count ?? 0;
            return <tr key={ad.id}>
              <th scope="row" className={`${cell} font-semibold`}><Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={`/ads/${ad.id}`} className="text-brand-blue underline">{ad.title}</Link></th>
              <td className={cell}><span className="block font-medium">{ad.poster.name}</span><span className="break-all text-xs text-neutral-500">{ad.poster.email ?? "Social account · no email"}</span></td>
              <td className={cell}>{ad.isPaused ? "Paused" : statusLabels[ad.status]}</td><td className={cell}>{counts?._sum.views ?? 0}</td><td className={cell}>{accounts}</td><td className={cell}>{(counts?._count ?? 0) - accounts}</td><td className={cell}>{date(ad.createdAt)}</td>
              <td className={cell}>{ad.status !== "ACTIVE" && ad.claimedBy ? <><span className="block font-semibold">{ad.claimedBy.name}</span><span className="block break-all text-xs text-neutral-500">{ad.claimedBy.email ?? "Social account · no email"}</span><span className="block text-xs text-neutral-500">{ad.status === "COMPLETED" ? "Completed pickup" : "Booked for pickup"}</span></> : ad.status === "ACTIVE" ? "Not booked" : "No pickup user recorded"}</td>
              <td className={cell}>{ad.status !== "ACTIVE" && ad.claimedBy ? ad.claimedSlot ? slotLabel(ad.claimedSlot) : "Time not recorded" : "—"}</td>
            </tr>;
          })}</tbody>
        </table>{ads.length === 0 && <p className="p-4 text-sm text-neutral-500">No matching ads.</p>}</div>
        {pager("adsPage", adsPage, adCount, "ads")}
      </div>
    </section>
    <section id="browsers" aria-labelledby="browsers-heading">
      <h2 id="browsers-heading" className="mb-3 text-xl font-bold">Guest browser fingerprints</h2>
      <p className="mb-3 text-sm leading-relaxed text-neutral-600">One row per anonymous browser ID, across all ads. The fingerprint is a hashed ID from the browser&apos;s visitor cookie. Repeat visits keep the same ID and update Last seen. Clearing cookies or using another browser creates a new ID, so this list measures browsers rather than individual people. Select the ads count to see which ads that browser viewed.</p>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <caption className="sr-only">Guest browser fingerprints and ad visits</caption>
          <thead className="bg-neutral-50"><tr>{["Browser fingerprint", "Ads viewed", "First seen", "Last seen"].map(label => <th key={label} scope="col" className={heading}>{label}</th>)}</tr></thead>
          <tbody>{browsers.map(guest => <tr key={guest.visitorKey}>
            <th scope="row" className={`${cell} font-normal`}><code className="block min-w-40 max-w-80 break-all text-xs">{guest.visitorKey}</code></th>
            <td className={cell}><Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({ browser: guest.visitorKey, adsPage: "1", q: "", poster: "" }, "ads")} className="whitespace-nowrap font-semibold text-brand-blue underline" aria-label={`View ${guest._count} ${guest._count === 1 ? "ad" : "ads"} viewed by browser ${guest.visitorKey}`}>{guest._count} {guest._count === 1 ? "ad" : "ads"}</Link></td>
            <td className={cell}>{date(guest._min.firstSeenAt)}</td><td className={cell}>{date(guest._max.lastSeenAt)}</td>
          </tr>)}</tbody>
        </table>{browsers.length === 0 && <p className="p-4 text-sm text-neutral-500">No guest browsers have viewed ads yet.</p>}</div>
        {pager("browsersPage", browsersPage, guestCount, "browsers")}
      </div>
    </section>
  </main>;
}
