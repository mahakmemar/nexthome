import { UnreadMessageBadge } from "@/components/UnreadMessages";
import Link from "next/link";
import { ChatBubbleLeftRightIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { getAccountConversations } from "@/lib/messages";

export async function AccountMessages({ userId, page = 1, full = false }: { userId: string; page?: number; full?: boolean }) {
  const pageSize = full ? 20 : 5;
  const { conversations, hasMore } = await getAccountConversations(userId, pageSize, (page - 1) * pageSize);
  return (
    <section aria-labelledby="account-messages-title" className="overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-brand-border px-4 py-3 text-brand-navy">
        <div className="flex items-center gap-2">
          <ChatBubbleLeftRightIcon aria-hidden="true" className="h-5 w-5" />
          <h2 id="account-messages-title" className="font-bold">Messages</h2><UnreadMessageBadge />
        </div>
        {!full && <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/account/messages" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2">View all</Link>}
      </div>
      {conversations.length === 0 ? <p className="p-4 text-sm leading-relaxed text-neutral-600">{page > 1 ? "No more conversations." : "No messages yet. Your conversations about pickups will appear here."}</p> : (
        <ul className="divide-y divide-brand-border">
          {conversations.map(thread => (
            <li key={`${thread.adId}:${thread.buyerId}`}>
              <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href={`/account/messages/${encodeURIComponent(thread.adId)}/${encodeURIComponent(thread.buyerId)}`} className="flex min-h-11 items-center gap-3 px-4 py-4 hover:bg-brand-tint focus-visible:bg-brand-tint">
                <div className="min-w-0 flex-1">
                  <p className="break-words font-bold text-brand-navy">{thread.otherName}{thread.unreadCount > 0 && <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs text-white" aria-label={`${thread.unreadCount} unread messages`}>{thread.unreadCount > 99 ? "99+" : thread.unreadCount}</span>}</p>
                  <p className="mt-1 truncate text-sm font-semibold text-neutral-800">{thread.title}</p>
                  <p className="mt-1 truncate text-sm text-neutral-600">{thread.mine ? "You: " : ""}{thread.preview}</p>
                  <p className="mt-2 text-xs text-neutral-500">{thread.sentAt} · {thread.isBooked ? "Pickup booked" : "Past pickup"}</p>
                </div>
                <ChevronRightIcon aria-hidden="true" className="h-5 w-5 shrink-0 text-brand-navy" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {full && (page > 1 || hasMore) && <nav aria-label="Message pages" className="flex justify-between gap-4 border-t border-brand-border px-4 py-3 text-sm font-bold text-brand-navy">
        {page > 1 ? <Link data-observe="navigation" data-observe-target="navigation.navigate.8" className="inline-flex min-h-11 items-center" href={`/account/messages?page=${page - 1}`}>Previous</Link> : <span />}
        {hasMore && <Link data-observe="navigation" data-observe-target="navigation.navigate.8" className="inline-flex min-h-11 items-center" href={`/account/messages?page=${page + 1}`}>Next</Link>}
      </nav>}
    </section>
  );
}
