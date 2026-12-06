import * as webpush from "web-push";
import { db } from "@/lib/db";
import { pushProvider } from "@/lib/push-validation";
import { observeOperation } from "@/lib/observe-operation";

export type PushNotice = { title: string; body: string; url: string; tag: string };
export function pushPublicKey() {
  return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null;
}

export const pushTransport = { send: webpush.sendNotification };

export async function notifyUser(userId: string, notice: PushNotice, device?: { endpoint: string; sessionHash: string }): Promise<number> {
  return observeOperation("notification.send", { "notification.recipient_id": userId, "push.configured": !!pushPublicKey() }, async span => {
    if (!pushPublicKey() || process.env.SIMULATE === "1") { span.setAttribute("app.outcome", "skipped"); return 0; }
    const subscriptions = await db.pushSubscription.findMany({
      where: { userId, expiresAt: { gt: new Date() }, ...(device || {}) }, take: 20,
    });
    let delivered = 0;
    span.setAttribute("push.attempted", subscriptions.length);
    await Promise.all(subscriptions.map(subscription => observeOperation("notification.deliver", { "push.provider": pushProvider(new URL(subscription.endpoint)) ?? "other" }, async delivery => {
      try {
        await pushTransport.send({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(notice), {
          vapidDetails: { subject: "mailto:support@theswapcommunity.com", publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
          TTL: 3600, timeout: 8000,
          headers: pushProvider(new URL(subscription.endpoint)) === "microsoft" ? { "X-WNS-Type": "wns/raw" } : {},
        });
        delivered++;
        delivery.setAttribute("app.outcome", "success");
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        delivery.setAttributes({ "app.outcome": status === 404 || status === 410 ? "expired" : "error", ...(typeof status === "number" ? { "http.response.status_code": status } : {}) });
        if (status === 404 || status === 410) await db.pushSubscription.deleteMany({ where: { id: subscription.id } });
        // No endpoint, key, message, or provider response bodies in logs.
      }
    })));
    span.setAttributes({ "push.delivered": delivered, "app.outcome": !subscriptions.length ? "no_devices" : delivered === subscriptions.length ? "success" : "error" });
    return delivered;
  });
}
