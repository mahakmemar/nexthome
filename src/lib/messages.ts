import { APP_TIME_ZONE } from "@/lib/slots";
import { db } from "@/lib/db";
import type { ThreadMessage } from "@/lib/message-rules";

// Server-only. Who may read and write the messages of an ad.
//
// Messages exist only between the poster and the buyer who has the ad booked. Both can read the
// thread while the ad is booked or completed. Only while it is booked can either of them write.
// Account history also allows the two original participants to read closed conversations.

export type ThreadAccess = {
  adId: string;
  /** What the viewer is in this thread. */
  role: "poster" | "buyer";
  buyerId: string;
  /** The other person's name. */
  otherName: string;
  /** True while the ad is booked. */
  canSend: boolean;
};

export async function getThreadAccess(adId: string, userId: string): Promise<ThreadAccess | null> {
  const ad = await db.ad.findUnique({ where: { id: adId }, include: { poster: true, claimedBy: true } });
  if (!ad || !ad.claimedById || !ad.claimedBy) return null;
  if (ad.status !== "CLAIMED" && ad.status !== "COMPLETED") return null;

  const role = ad.posterId === userId ? "poster" : ad.claimedById === userId ? "buyer" : null;
  if (!role) return null;
  return {
    adId,
    role,
    buyerId: ad.claimedById,
    otherName: role === "poster" ? ad.claimedBy.name : ad.poster.name,
    canSend: ad.status === "CLAIMED",
  };
}

/** Account history is scoped to an exact ad/buyer pair, including closed bookings. */
export async function getAccountThreadAccess(adId: string, buyerId: string, userId: string): Promise<ThreadAccess | null> {
  const ad = await db.ad.findUnique({ where: { id: adId }, select: { posterId: true, claimedById: true, status: true, poster: { select: { name: true } } } });
  if (!ad || (ad.posterId !== userId && buyerId !== userId)) return null;
  const exists = await db.message.findFirst({ where: { adId, buyerId }, select: { id: true } });
  if (!exists) return null;
  const buyer = await db.user.findUnique({ where: { id: buyerId }, select: { name: true } });
  return {
    adId, buyerId,
    role: ad.posterId === userId ? "poster" : "buyer",
    otherName: ad.posterId === userId ? buyer?.name ?? "Neighbour" : ad.poster.name,
    canSend: ad.status === "CLAIMED" && ad.claimedById === buyerId,
  };
}

/** Only conversations this viewer participated in; newest activity first. */
export async function getAccountConversations(userId: string, take = 5, skip = 0) {
  const groups = await db.message.groupBy({
    by: ["adId", "buyerId"],
    where: { OR: [{ buyerId: userId }, { ad: { posterId: userId } }] },
    _max: { createdAt: true },
    orderBy: [{ _max: { createdAt: "desc" } }, { adId: "asc" }, { buyerId: "asc" }],
    take: take + 1, skip,
  });
  const rows = await Promise.all(groups.slice(0, take).map(async ({ adId, buyerId }) => {
    const latest = await db.message.findFirst({
      where: { adId, buyerId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { ad: { select: { title: true, posterId: true, claimedById: true, status: true, poster: { select: { name: true } } } } },
    });
    if (!latest) return null;
    const buyer = latest.ad.posterId === userId ? await db.user.findUnique({ where: { id: buyerId }, select: { name: true } }) : null;
    return {
      adId, buyerId, title: latest.ad.title,
      otherName: latest.ad.posterId === userId ? buyer?.name ?? "Neighbour" : latest.ad.poster.name,
      preview: latest.body, mine: latest.senderId === userId, sentAt: sentAtLabel(latest.createdAt),
      canSend: latest.ad.status === "CLAIMED" && latest.ad.claimedById === buyerId,
    };
  }));
  return { conversations: rows.filter(row => row !== null), hasMore: groups.length > take };
}

const sentAtLabel = (date: Date) =>
  date.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });

export async function getThread(access: ThreadAccess, viewerId: string): Promise<ThreadMessage[]> {
  const rows = await db.message.findMany({
    where: { adId: access.adId, buyerId: access.buyerId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { sender: { select: { name: true } } },
  });
  return rows.map((m) => ({
    id: m.id,
    body: m.body,
    mine: m.senderId === viewerId,
    senderName: m.sender.name,
    sentAt: sentAtLabel(m.createdAt),
  }));
}
