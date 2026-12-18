import { AdminTable } from "@/components/AdminTable";
import Link from "next/link";
import { db } from "@/lib/db";
import { currentMs } from "@/lib/now";
import { PICKUP_IDLE_MS } from "@/lib/pickup-funnel";

export function pickupFunnelDays(raw?: string) { return raw === "7" ? 7 : raw === "90" ? 90 : 30; }
const PAGE_SIZE = 25;
const cell = "border-t border-brand-border px-4 py-3 text-left align-top";
function date(value: Date) {
  return <time dateTime={value.toISOString()}>{value.toLocaleString("en-CA", { timeZone: "America/Vancouver", dateStyle: "medium", timeStyle: "short" })}</time>;
}

/** Mounted only inside the administrator-guarded page. */
export async function PickupFunnelDashboard({ days, rawPage, params }: { days: number; rawPage?: string; params: Record<string, string | undefined> }) {
  const now = currentMs();
  const where = { startedAt: { gte: new Date(now - days * 86_400_000), lte: new Date(now) } };
  const leftWhere = { ...where, signInOpenedAt: { not: null }, emailSubmittedAt: null, oauthStartedAt: null, signedInAt: null, bookedAt: null, OR: [{ emailLeftAt: { not: null } }, { lastSeenAt: { lt: new Date(now - PICKUP_IDLE_MS) } }] };
  const [counts, left] = await Promise.all([
    db.pickupJourney.aggregate({ where, _count: { _all: true, pickupClickedAt: true, signInOpenedAt: true, emailSubmittedAt: true, oauthStartedAt: true, signedInAt: true, bookedAt: true } }),
    db.pickupJourney.count({ where: leftWhere }),
  ]);
  const total = counts._count._all;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, rawPage && /^\d{1,6}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1);
  const journeys = await db.pickupJourney.findMany({ where, orderBy: [{ startedAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: { user: { select: { name: true, email: true } }, ad: { select: { title: true, publicArea: true } } } });
  const metrics = [
    ["Ad visits", total], ["Clicked Pick up", counts._count.pickupClickedAt], ["Opened sign-in", counts._count.signInOpenedAt],
    ["Submitted email", counts._count.emailSubmittedAt], ["Started Google/Facebook", counts._count.oauthStartedAt],
    ["Signed in from pickup", counts._count.signedInAt], ["Booked a pickup", counts._count.bookedAt], ["Left before email", left],
  ] as const;
  function href(changes: Record<string, string>) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, value);
    for (const [key, value] of Object.entries(changes)) query.set(key, value);
    return `/admin?${query}#pickup-funnel`;
  }
  return <section id="pickup-funnel" aria-labelledby="pickup-funnel-heading" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="pickup-funnel-heading" className="text-xl font-bold">Pickup funnel</h2><p className="mt-1 text-sm text-neutral-600">From viewing an ad to booking a pickup</p></div>
      <nav aria-label="Pickup funnel date range" className="flex gap-2">{[7, 30, 90].map(value => <Link key={value} data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" aria-current={days === value ? "page" : undefined} href={href({ funnelDays: String(value), journeysPage: "1" })} className={`rounded-[var(--radius-btn)] border px-3 py-2 text-sm font-semibold ${days === value ? "border-brand-navy bg-brand-navy text-white" : "border-brand-border bg-white"}`}>{value} days</Link>)}</nav>
    </div>
    <dl className="grid grid-cols-2 gap-3 desktop:grid-cols-4">{metrics.map(([label, value]) => <div key={label} className="rounded-[var(--radius-card)] border border-brand-border bg-white p-4"><dt className="text-sm text-neutral-600">{label}</dt><dd className="mt-2 text-3xl font-extrabold text-brand-navy">{value.toLocaleString("en-CA")}</dd><div className="mt-3 h-1.5 overflow-hidden rounded bg-neutral-100" aria-hidden="true"><div className="h-full bg-brand-pink" style={{ width: `${total ? value / total * 100 : 0}%` }} /></div></div>)}</dl>
    <p className="text-sm leading-relaxed text-neutral-600">Tracking begins with this release. Each journey starts with an ad visit in a browser tab; 30 minutes of inactivity starts a new journey. Sellers viewing their own ads are excluded. Counts follow journeys that began in this date range and may overlap: social sign-in skips email, and existing signed-in users can book directly. “Left before email” means leaving the sign-in form or 30 minutes without activity before continuing with email or social sign-in. This measures observed steps, not intent.</p>
    <p className="text-sm leading-relaxed text-neutral-600">Emails appear only for known signed-in accounts. Typed or unsubmitted emails are never collected here. Pickup area is the ad’s public location. Times are shown in Vancouver time. These journeys are separate from the search and filters below.</p>
    <AdminTable title="Individual pickup journeys">
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
      <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Individual pickup journeys</caption>
        <thead className="bg-neutral-50"><tr>{["Visitor / account", "Ad / pickup area", "Progress", "Started", "Last activity"].map(label => <th key={label} scope="col" className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-neutral-600">{label}</th>)}</tr></thead>
        <tbody>{journeys.map(journey => {
          const leftEmail = journey.signInOpenedAt && !journey.emailSubmittedAt && !journey.oauthStartedAt && !journey.signedInAt && !journey.bookedAt && (journey.emailLeftAt || journey.lastSeenAt.getTime() < now - PICKUP_IDLE_MS);
          const outcome = journey.bookedAt ? "Booked a pickup" : journey.signedInAt ? "Signed in" : journey.emailSubmittedAt ? "Continued with email" : journey.oauthStartedAt ? `Started ${journey.oauthProvider === "facebook" ? "Facebook" : "Google"}` : leftEmail ? "Left before email" : journey.signInOpenedAt ? "At sign-in" : journey.pickupClickedAt ? "Clicked Pick up" : "Viewed ad";
          const steps = [["Viewed", journey.startedAt], ["Pick up clicked", journey.pickupClickedAt], ["Sign-in opened", journey.signInOpenedAt], ["Email submitted", journey.emailSubmittedAt], ["Social selected", journey.oauthStartedAt], ["Signed in", journey.signedInAt], ["Booked", journey.bookedAt], ["Left email step", journey.emailLeftAt]] as const;
          return <tr key={journey.id}><th scope="row" className={`${cell} font-normal`}><span className="block font-semibold">{journey.user?.name ?? `Visitor ${journey.visitorKey.slice(0, 12)}`}</span><span className="break-all text-xs text-neutral-500">{journey.user ? journey.user.email ?? "Social account · no email" : "Anonymous"}</span></th>
            <td className={cell}><Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={`/ads/${journey.adId}`} className="font-semibold text-brand-blue underline">{journey.ad.title}</Link><span className="mt-1 block text-xs text-neutral-500">{journey.ad.publicArea}</span></td>
            <td className={`${cell} min-w-56`}><p className="font-semibold">{outcome}</p>{journey.signInMethod && <p className="text-xs text-neutral-500">Via {journey.signInMethod.replace("_", " ")}</p>}<ol className="mt-2 space-y-1 text-xs text-neutral-600">{steps.filter(([, at]) => at).map(([label, at]) => <li key={label}>{label} · {date(at!)}</li>)}</ol></td>
            <td className={cell}>{date(journey.startedAt)}</td><td className={cell}>{date(journey.lastSeenAt)}</td></tr>;
        })}</tbody>
      </table>{!journeys.length && <p className="p-4 text-sm text-neutral-500">No pickup journeys in this date range yet.</p>}</div>
      <nav aria-label="Pickup journey pages" className="flex items-center justify-between gap-3 border-t border-brand-border px-4 py-3 text-sm">{page > 1 ? <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({ journeysPage: String(page - 1) })} className="text-brand-blue underline">Previous</Link> : <span />}<span>Page {page} of {pages} · {total} journeys</span>{page < pages ? <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href({ journeysPage: String(page + 1) })} className="text-brand-blue underline">Next</Link> : <span />}</nav>
    </div>
    </AdminTable>
  </section>;
}
