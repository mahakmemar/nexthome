import type { Metadata } from "next";
import Image from "next/image";
import { db } from "@/lib/db";
import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { releaseMissedPickups } from "@/lib/auto-release";
import { AdCard } from "@/components/AdCard";
import { FacebookShare } from "@/components/FacebookShare";
import { SellerAdActions } from "@/components/SellerAdActions";
import { adForViewer } from "@/lib/pickup-privacy";
import { SavedAdDraft } from "@/components/SavedAdDraft";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export const dynamic = "force-dynamic";

export default async function MyAdsPage() {
  await releaseMissedPickups();
  const viewer = await getSessionUser();

  // Both lists belong only to the signed-in account, including older ads.
  const [posted, claimed, drafts] = await Promise.all([
    viewer
      ? db.ad.findMany({ where: { posterId: viewer.id }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
    viewer
      ? db.ad.findMany({ where: { claimedById: viewer.id }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
    viewer ? db.adDraft.findMany({ where: { ownerId: viewer.id, publishedAdId: null }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);

  // Finished pick-ups (the seller marked them completed) go to the Completed section at the end,
  // whether you posted the ad or picked it up.
  const isDone = (ad: { status: string }) => ad.status === "COMPLETED";
  const completed = [...posted, ...claimed]
    .filter(isDone)
    .filter((ad, i, all) => all.findIndex((other) => other.id === ad.id) === i)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const postedOpen = posted.filter((ad) => !isDone(ad));
  const claimedOpen = claimed.filter((ad) => !isDone(ad));
  const appUrl = process.env.APP_URL || "http://localhost:3000";

  return (
    <div className="px-4 py-5 desktop:px-8 desktop:py-8">
      <h1 className="mb-4 text-2xl font-bold text-neutral-900">My ads</h1>
      <SavedAdDraft />
      {drafts.length > 0 && <section aria-labelledby="item-drafts-heading" className="mb-8">
        <h2 id="item-drafts-heading" className="text-lg font-bold">Drafts to review</h2>
        <p className="mb-4 mt-1 text-sm text-neutral-600">Saved for later. Review and publish each ad individually. These items are not public yet.</p>
        <div className="grid grid-cols-2 gap-3 desktop:grid-cols-3">{drafts.map(draft => {
          const data = JSON.parse(draft.data);
          return <Link data-observe="navigation" data-observe-target="navigation.reviewDraft.1" key={draft.id} href={`/post/drafts/${draft.id}`} className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
            {data.photos?.[0] && <Image src={data.photos[0]} alt={data.title || "Unpublished item"} width={320} height={240} className="aspect-[4/3] w-full object-cover" />}
            <div className="p-3"><p className="text-xs text-neutral-500">Unpublished draft</p><p className="mt-1 font-semibold">{data.title || "Add an item title"}</p><p className="mt-2 text-sm font-semibold text-brand-blue">Review and publish</p></div>
          </Link>;
        })}</div>
      </section>}
      <Link data-observe="navigation" data-observe-target="navigation.several.1" href="/post/several" className="mb-6 inline-block rounded-[var(--radius-btn)] border border-brand-border px-4 py-3 text-sm font-semibold text-brand-blue">Post several items</Link>
      {!viewer && (
        <div className="mb-6">
          <Link data-observe="navigation" data-observe-target="navigation.navigate.10" href="/login?next=/my-ads"
            className="inline-block rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-sm font-bold text-on-cta">
            Log in or sign up
          </Link>
          <p className="mt-2 text-sm text-neutral-500">See your posted ads and bookings.</p>
        </div>
      )}

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold text-foreground">
          Posted by you
        </h2>
        {postedOpen.length === 0 ? (
          <p className="text-sm text-neutral-500">{viewer ? "You haven't posted any ads yet." : "Your posted ads will appear here after you log in."}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
            {postedOpen.map((ad) => (
              <div key={ad.id} className="min-w-0">
                <AdCard ad={adForViewer(ad, null)} className="block w-full" />
                <SellerAdActions ad={ad} />
                {!ad.isPaused && <FacebookShare title={ad.title} description={ad.description} price={ad.price} publicArea={ad.publicArea} status={ad.status} adUrl={new URL(`/ads/${ad.id}`, appUrl).href} />}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-foreground">
          Booked by you
        </h2>
        {claimedOpen.length === 0 ? (
          <p className="text-sm text-neutral-500">{viewer ? "You haven't booked any ads yet." : "Your booked ads will appear here after you log in."}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
            {claimedOpen.map((ad) => (
              <AdCard key={ad.id} ad={adForViewer(ad, null)} className="w-full" />
            ))}
          </div>
        )}
      </section>

      <section className="mt-8" aria-labelledby="completed-heading">
        <h2 id="completed-heading" className="mb-3 text-lg font-bold text-foreground">
          Completed
        </h2>
        {completed.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing completed yet.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
            {completed.map((ad) => (
              <div key={ad.id} className="min-w-0"><AdCard ad={adForViewer(ad, null)} className="block w-full" />
                {ad.posterId === viewer?.id && <SellerAdActions ad={ad} />}
                {ad.posterId === viewer?.id && !ad.isPaused && <FacebookShare title={ad.title} description={ad.description} price={ad.price} publicArea={ad.publicArea} status={ad.status} adUrl={new URL(`/ads/${ad.id}`, appUrl).href} />}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
