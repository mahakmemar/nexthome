import { APP_TIME_ZONE } from "@/lib/slots";
import { db } from "@/lib/db";
import type { ThreadMessage } from "@/lib/message-rules";

// Server-only. Who may read and write the messages of an ad.
//
// Messages exist only between the poster and the buyer who has the ad booked. Both can read the
// thread while the ad is booked or completed. Only while it is booked can either of them write.
// If the booking is cancelled or released there is no buyer, so nobody can read or write.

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
