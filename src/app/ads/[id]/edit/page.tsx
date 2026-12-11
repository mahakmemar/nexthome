import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { isSlotInPast, parseSlots } from "@/lib/slots";
import { AdEditor } from "@/components/AdEditor";
import { SellerAdActions } from "@/components/SellerAdActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manage ad | SwapCommunity", robots: { index: false, follow: false } };

export default async function EditAdPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { id } = await params;
  const relist = (await searchParams).mode === "relist";
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/ads/${id}/edit${relist ? "?mode=relist" : ""}`)}`);
  const ad = await db.ad.findUnique({ where: { id } });
  if (!ad || ad.posterId !== user.id) notFound();
  const allowed = relist ? ad.status === "COMPLETED" : ad.status === "ACTIVE";
  return <main className="mx-auto max-w-2xl px-4 py-6 pb-28 desktop:pb-8">
    <Link data-observe="navigation" data-observe-target="navigation.navigate.1" href={`/ads/${id}`} className="text-sm font-semibold text-brand-blue underline">Back to ad</Link>
    <h1 className="mb-5 mt-4 text-2xl font-bold">{relist ? "Relist ad" : "Edit ad"}</h1>
    <p className="mb-4 text-sm text-neutral-600">Pick-up location: {ad.address}. The location and carrying details will stay the same.</p>
    {allowed ? <AdEditor ad={{ id, title: ad.title, description: ad.description, publicArea: ad.publicArea, price: ad.price, photos: JSON.parse(ad.photos), timeSlots: parseSlots(ad.timeSlots).filter(slot => !isSlotInPast(slot)), hadExpiredTimes: parseSlots(ad.timeSlots).some(slot => isSlotInPast(slot)), contentVersion: ad.contentVersion, isPaused: ad.isPaused }} relist={relist} requestId={randomUUID()} />
      : <><p className="text-sm text-neutral-600">{ad.status === "CLAIMED" ? "This ad is booked. Its agreed details stay unchanged until the booking ends." : "Use Edit ad for an available ad, or Relist ad to publish a completed item again."}</p>{ad.status !== "CLAIMED" && <SellerAdActions ad={ad} />}</>}
  </main>;
}
