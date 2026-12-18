import { AdminTable } from "@/components/AdminTable";
import { WelcomeLinkActions } from "@/components/WelcomeLinkActions";
import Image from "next/image";
import Link from "next/link";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { guestDraftItems } from "@/lib/guest-welcome-dashboard";

const PAGE_SIZE = 25;
const cell = "border-t border-brand-border px-4 py-4 align-top";
function date(value: Date) {
  return <time dateTime={value.toISOString()}>{value.toLocaleString("en-CA", { timeZone: "America/Vancouver", dateStyle: "medium", timeStyle: "short" })}</time>;
}

/** This section is rendered only after the Admin page checks administrator access. */
export async function GuestWelcomeDashboard({ params }: { params: Record<string, string | undefined> }) {
  const [total, opened, published, adCounts] = await Promise.all([
    db.welcomeInvite.count(),
    db.welcomeInvite.count({ where: { firstOpenedAt: { not: null } } }),
    db.welcomeInvite.count({ where: { redeemedAt: { not: null } } }),
    db.$queryRaw<{ total: bigint }[]>`SELECT COALESCE(SUM(CASE WHEN json_valid("drafts") THEN json_array_length("drafts") ELSE 0 END), 0) AS total FROM "WelcomeInvite"`,
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const raw = params.guestLinksPage;
  const page = Math.min(pages, raw && /^\d{1,6}$/.test(raw) ? Math.max(1, Number(raw)) : 1);
  const invites = await db.welcomeInvite.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE,
    select: { id: true, name: true, email: true, drafts: true, createdAt: true, expiresAt: true, revokedAt: true, redeemedAt: true, firstOpenedAt: true, lastOpenedAt: true, user: { select: { name: true, email: true } } },
  });
  const draftIds = invites.flatMap(invite => guestDraftItems(invite.drafts).map(item => item.id));
  const publishedDrafts = draftIds.length ? await db.adDraft.findMany({ where: { id: { in: draftIds }, publishedAdId: { not: null } }, select: { id: true, publishedAdId: true } }) : [];
  const existingAds = publishedDrafts.length ? await db.ad.findMany({ where: { id: { in: publishedDrafts.map(draft => draft.publishedAdId!) } }, select: { id: true } }) : [];
  const available = new Set(existingAds.map(ad => ad.id));
  const publishedIds = new Map(publishedDrafts.filter(draft => available.has(draft.publishedAdId!)).map(draft => [draft.id, draft.publishedAdId!]));
  const removedDrafts = new Set(publishedDrafts.filter(draft => !available.has(draft.publishedAdId!)).map(draft => draft.id));
  function href(next: number) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value !== undefined) query.set(key, value);
    query.set("guestLinksPage", String(next));
    return `/admin?${query}#guest-welcome-links`;
  }
  return <section id="guest-welcome-links" aria-labelledby="guest-welcome-heading" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="guest-welcome-heading" className="text-xl font-bold">Guest users &amp; welcome links</h2><p className="mt-1 text-sm text-neutral-600">Prepared guest ads, link openings and publication progress</p></div>
      <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href="/admin/welcome" className="text-sm font-semibold text-brand-blue underline">Create a guest welcome link</Link>
    </div>
    <dl className="grid grid-cols-2 gap-3 desktop:grid-cols-4">{[
      ["Guest links created", total], ["Ads prepared", Number(adCounts[0]?.total ?? 0)], ["Links with recorded opens", opened], ["Links published", published],
    ].map(([label, value]) => <div key={label} className="rounded-2xl border border-brand-border bg-white p-4"><dt className="text-sm text-neutral-600">{label}</dt><dd className="mt-2 text-3xl font-bold text-brand-navy">{value.toLocaleString("en-CA")}</dd></div>)}</dl>
    <AdminTable title="Guest welcome links table">
    <div className="overflow-hidden rounded-2xl border border-brand-border bg-white">
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <caption className="sr-only">Guest welcome links, prepared ads and access history</caption>
        <thead className="bg-neutral-50"><tr>{["Guest / welcome link", "Welcome link", "Ads in this link", "Link opened?", "Status", "Created"].map(label => <th scope="col" key={label} className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-neutral-600">{label}</th>)}</tr></thead>
        <tbody>{invites.map(invite => {
          const items = guestDraftItems(invite.drafts);
          const status = invite.redeemedAt ? "Published" : invite.revokedAt ? "Revoked" : invite.expiresAt <= currentTime() ? "Expired" : "Guest · Unpublished";
          return <tr key={invite.id}>
            <th scope="row" className={`${cell} min-w-44 font-normal`}><p className="font-semibold">{invite.name}</p><p className="break-all text-xs text-neutral-600">{invite.email}</p><p className="mt-2 break-all font-mono text-[10px] text-neutral-500">Link ID: {invite.id}</p></th>
            <td className={cell}><WelcomeLinkActions id={invite.id} name={invite.name} unavailable={invite.revokedAt ? "Revoked" : invite.expiresAt <= currentTime() ? "Expired" : undefined} /></td>
            <td className={`${cell} min-w-60`}><p className="mb-3 text-xs text-neutral-500">{items.length} {items.length === 1 ? "ad" : "ads"}</p><ul className="space-y-3">{items.map(item => <li key={item.id}><details>
              <summary data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" className="cursor-pointer font-semibold text-brand-blue">{item.data.title}</summary>
              <div className="mt-2 max-w-sm space-y-2 rounded-xl bg-neutral-50 p-3"><div className="flex gap-2 overflow-x-auto">{item.data.photos.map(photo => <Image key={photo} src={photo} alt={item.data.title} width={96} height={80} className="h-20 w-24 flex-none rounded-lg object-cover" />)}</div><p className="whitespace-pre-wrap text-xs text-neutral-600">{item.data.description || "No description"}</p><p className="text-xs font-semibold">{item.data.price === 0 ? "Free" : `${item.data.priceMode === "pay" ? "Seller pays " : ""}$${item.data.price.toFixed(2)}`}</p><p className="text-xs text-neutral-600">Pickup: {item.data.address}</p></div>
            </details>{removedDrafts.has(item.id) && <p className="mt-1 text-xs font-semibold text-red-700">Removed ad</p>}{publishedIds.has(item.id) && <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={`/ads/${publishedIds.get(item.id)}`} className="mt-1 inline-block text-xs text-brand-blue underline">View published ad</Link>}</li>)}</ul>{!items.length && <p className="text-xs text-neutral-500">Draft details unavailable</p>}</td>
            <td className={`${cell} min-w-48`}>{invite.firstOpenedAt ? <><span className="inline-block rounded-full bg-brand-tint px-3 py-1 text-xs font-bold text-brand-navy">Opened</span><p className="mt-2 text-xs text-neutral-600">First: {date(invite.firstOpenedAt)}</p>{invite.lastOpenedAt && <p className="mt-1 text-xs text-neutral-600">Latest: {date(invite.lastOpenedAt)}</p>}</> : <><span className="inline-block rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-600">No recorded opens</span>{invite.redeemedAt && <p className="mt-2 text-xs text-neutral-500">Published before an opening was recorded.</p>}</>}</td>
            <td className={`${cell} min-w-44`}><p className="font-semibold">{status}</p>{invite.redeemedAt ? <><p className="mt-1 text-xs text-neutral-600">{date(invite.redeemedAt)}</p>{invite.user && <p className="mt-2 break-all text-xs text-neutral-600">Linked account: {invite.user.name}{invite.user.email ? ` · ${invite.user.email}` : ""}</p>}</> : <p className="mt-1 text-xs text-neutral-500">Expires {date(invite.expiresAt)}</p>}</td>
            <td className={`${cell} min-w-36 text-xs text-neutral-600`}>{date(invite.createdAt)}</td>
          </tr>;
        })}</tbody>
      </table>{!invites.length && <p className="p-5 text-sm text-neutral-500">No guest welcome links have been created yet.</p>}</div>
      <nav aria-label="Guest welcome link pages" className="flex items-center justify-between gap-3 border-t border-brand-border px-4 py-3 text-sm">
        {page > 1 ? <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href(page - 1)} className="text-brand-blue underline">Previous</Link> : <span />}
        <span>Page {page} of {pages} · {total} links</span>
        {page < pages ? <Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href={href(page + 1)} className="text-brand-blue underline">Next</Link> : <span />}
      </nav>
    </div>
    </AdminTable>
    <p className="text-xs text-neutral-500">Openings are recorded when a valid welcome link loads its guest ads. Admin visits and previews are excluded. Earlier visits before tracking began are unavailable. Each opening applies to all ads in that link.</p>
  </section>;
}
