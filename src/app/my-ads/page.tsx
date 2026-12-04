import { db } from "@/lib/db";
import Link from "next/link";
import { getSelfUser } from "@/lib/user";
import { getSessionUser } from "@/lib/session";
import { releaseMissedPickups } from "@/lib/auto-release";
import { AdCard } from "@/components/AdCard";

export const dynamic = "force-dynamic";

export default async function MyAdsPage() {
  await releaseMissedPickups();
  const self = await getSelfUser();
  // Ads you picked up belong to the account you're logged in with.
  const viewer = await getSessionUser();

  // Ads posted while logged in belong to that account. Older ads belong to the shared
  // "You" user, so those stay in the list too.
  const [posted, claimed] = await Promise.all([
    db.ad.findMany({
      where: { posterId: { in: viewer ? [viewer.id, self.id] : [self.id] } },
      orderBy: { createdAt: "desc" },
    }),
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

  return (
    <div className="px-4 py-5 desktop:px-8 desktop:py-8">
      <h1 className="mb-4 text-2xl font-bold text-neutral-900">My ads</h1>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold text-foreground">
          Posted by you
        </h2>
        {postedOpen.length === 0 ? (
          <p className="text-sm text-neutral-500">You haven&apos;t posted any ads yet.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
            {postedOpen.map((ad) => (
              <AdCard key={ad.id} ad={ad} className="w-full" />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold text-foreground">
          Picked up by you
        </h2>
        {!viewer ? (
          <p className="text-sm text-neutral-500">
            <Link href="/login?next=/my-ads" className="font-semibold text-brand-blue">
              Log in
            </Link>{" "}
            or{" "}
            <Link href="/signup?next=/my-ads" className="font-semibold text-brand-blue">
              sign up
            </Link>{" "}
            to see ads you&apos;ve picked up.
          </p>
        ) : claimedOpen.length === 0 ? (
          <p className="text-sm text-neutral-500">You haven&apos;t picked up any tasks yet.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
            {claimedOpen.map((ad) => (
              <AdCard key={ad.id} ad={ad} className="w-full" />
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
              <AdCard key={ad.id} ad={ad} className="w-full" />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
