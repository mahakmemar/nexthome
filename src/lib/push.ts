import * as webpush from "web-push";
import { db } from "@/lib/db";
import { pushProvider } from "@/lib/push-validation";

export type PushNotice = { title: string; body: string; url: string; tag: string };
export function pushPublicKey() {
  return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null;
}

export const pushTransport = { send: webpush.sendNotification };

export async function notifyUser(userId: string, notice: PushNotice, device?: { endpoint: string; sessionHash: string }): Promise<number> {
  if (!pushPublicKey() || process.env.SIMULATE === "1") return 0;
  const subscriptions = await db.pushSubscription.findMany({
    where: { userId, expiresAt: { gt: new Date() }, ...(device || {}) }, take: 20,
  });
  let delivered = 0;
  await Promise.all(subscriptions.map(async subscription => {
    try {
      await pushTransport.send({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(notice), {
        vapidDetails: { subject: "mailto:support@theswapcommunity.com", publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
        TTL: 3600, timeout: 8000,
        headers: pushProvider(new URL(subscription.endpoint)) === "microsoft" ? { "X-WNS-Type": "wns/raw" } : {},
      });
      delivered++;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.pushSubscription.deleteMany({ where: { id: subscription.id } });
      // No endpoint, key, message, or provider response bodies in logs.
    }
  }));
  return delivered;
}
