import { db } from "@/lib/db";
import { AdCard } from "@/components/AdCard";
import { releaseMissedPickups } from "@/lib/auto-release";
import { BookedAdsNotice } from "@/components/BookedAdsNotice";
import { adForViewer } from "@/lib/pickup-privacy";

export const dynamic = "force-dynamic";

export default async function AdsPage() {
  await releaseMissedPickups();
  const ads = await db.ad.findMany({
    where: { status: { in: ["ACTIVE", "CLAIMED"] }, isPaused: false },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="px-4 py-5 desktop:px-8 desktop:py-8">
      <h1 className="mb-4 text-2xl font-bold text-neutral-900">All ads</h1>
      {ads.some(ad => ad.status === "CLAIMED") && <BookedAdsNotice />}
      <div className="grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] desktop:gap-4">
        {ads.map((ad) => (
          <AdCard key={ad.id} ad={adForViewer(ad, null)} className="w-full" note={ad.status === "CLAIMED" ? "Booked · awaiting pick-up" : undefined} />
        ))}
      </div>
      {ads.length === 0 && (
        <p className="text-sm text-neutral-500">No ads right now.</p>
      )}
    </div>
  );
}
