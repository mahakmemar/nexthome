import { db } from "@/lib/db";
import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { releaseMissedPickups } from "@/lib/auto-release";
import { AdCard } from "@/components/AdCard";
import { FacebookShare } from "@/components/FacebookShare";
import { SellerAdActions } from "@/components/SellerAdActions";
import { adForViewer } from "@/lib/pickup-privacy";
import { SavedAdDraft } from "@/components/SavedAdDraft";

export const dynamic = "force-dynamic";

export default async function MyAdsPage() {
  await releaseMissedPickups();
  const viewer = await getSessionUser();

  // Both lists belong only to the signed-in account, including older ads.
  const [posted, claimed] = await Promise.all([
    viewer
      ? db.ad.findMany({ where: { posterId: viewer.id }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
    viewer
      ? db.ad.findMany({ where: { claimedById: viewer.id }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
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
                {ad.status === "ACTIVE" && !ad.isPaused && <FacebookShare title={ad.title} adUrl={new URL(`/ads/${ad.id}`, appUrl).href} />}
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
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
