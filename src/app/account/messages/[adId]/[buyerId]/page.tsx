import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MessagesSection } from "@/components/MessagesSection";
import { getAccountThreadAccess, getThread } from "@/lib/messages";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conversation | SwapCommunity", robots: { index: false, follow: false } };

export default async function ConversationPage({ params }: { params: Promise<{ adId: string; buyerId: string }> }) {
  const { adId, buyerId } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/account/messages/${adId}/${buyerId}`)}`);
  const thread = await getAccountThreadAccess(adId, buyerId, user.id);
  if (!thread) notFound();
  const [ad, messages] = await Promise.all([
    db.ad.findUnique({ where: { id: adId }, select: { title: true } }),
    getThread(thread, user.id),
  ]);
  if (!ad) notFound();
  return <div className="mx-auto max-w-xl px-4 pb-28 pt-6">
    <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/account/messages" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-navy">← All messages</Link>
    <h1 className="mt-4 break-words font-display text-2xl font-bold text-brand-navy">{ad.title}</h1>
    <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/ads/${adId}`} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand-navy underline underline-offset-2">View ad</Link>
    <MessagesSection key={`${adId}:${buyerId}`} adId={adId} buyerId={buyerId} otherName={thread.otherName} initialMessages={messages} initialCanSend={thread.canSend} />
  </div>;
}
