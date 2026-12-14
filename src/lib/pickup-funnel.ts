import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";

export type PickupStage = "pickup_clicked" | "sign_in_opened" | "email_left" | "email_submitted" | "oauth_started" | "signed_in" | "booked";
export type PickupSignInMethod = "password" | "email_code" | "email_link" | "email_signup" | "google" | "facebook";
export const PICKUP_IDLE_MS = 30 * 60_000;

function hmac(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Pickup tracking requires SESSION_SECRET.");
  return createHmac("sha256", secret).update(value).digest("hex");
}
export const pickupVisitorKey = (visitor: string) => hmac(`browser:${visitor}`);
function signToken(id: string) {
  const body = Buffer.from(JSON.stringify({ id, exp: Date.now() + 86_400_000 })).toString("base64url");
  return `${body}.${hmac(`pickup-token:${body}`)}`;
}
function tokenId(token: string) {
  if (token.length > 1024) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra || !/^[a-f0-9]{64}$/.test(signature)) return null;
  const expected = Buffer.from(hmac(`pickup-token:${body}`), "hex");
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof payload.id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(payload.id)
      && typeof payload.exp === "number" && payload.exp > Date.now() ? payload.id : null;
  } catch { return null; }
}

export async function beginPickupJourney(input: { adId: string; visitor: string; clientId: string; userId?: string | null }, now = currentTime()) {
  if (!/^[a-f0-9]{32}$/.test(input.clientId)) return null;
  const ad = await db.ad.findUnique({ where: { id: input.adId }, select: { posterId: true, isPaused: true } });
  if (!ad || ad.isPaused || ad.posterId === input.userId) return null;
  let clientId = input.clientId;
  let journeyKey = hmac(`pickup:${input.visitor}:${clientId}`);
  const previous = await db.pickupJourney.findUnique({ where: { adId_journeyKey: { adId: input.adId, journeyKey } } });
  // A shared browser switching accounts must never relabel an earlier person's journey.
  if (previous?.userId && previous.userId !== input.userId) {
    clientId = randomBytes(16).toString("hex");
    journeyKey = hmac(`pickup:${input.visitor}:${clientId}`);
  }
  const journey = await db.pickupJourney.upsert({
    where: { adId_journeyKey: { adId: input.adId, journeyKey } },
    create: { adId: input.adId, journeyKey, visitorKey: pickupVisitorKey(input.visitor), userId: input.userId ?? null, startedAt: now, lastSeenAt: now },
    update: { lastSeenAt: now, ...(input.userId ? { userId: input.userId } : {}) },
  });
  return { token: signToken(journey.id), clientId };
}

export async function recordPickupStage(input: {
  token: string; visitor: string; stage: PickupStage; userId?: string | null;
  method?: PickupSignInMethod; provider?: "google" | "facebook"; adId?: string;
}, now = currentTime()) {
  const id = tokenId(input.token);
  if (!id) return false;
  return db.$transaction(async tx => {
    const journey = await tx.pickupJourney.findUnique({ where: { id }, include: { ad: { select: { posterId: true } } } });
    if (!journey || journey.visitorKey !== pickupVisitorKey(input.visitor)
      || input.adId && journey.adId !== input.adId
      || journey.userId && journey.userId !== input.userId) return false;
    if (input.userId === journey.ad.posterId) {
      await tx.pickupJourney.delete({ where: { id } });
      return false;
    }
    if ((input.stage === "signed_in" || input.stage === "booked") && !input.userId) return false;
    if (!journey.pickupClickedAt && !["pickup_clicked", "booked"].includes(input.stage)) return false;
    if (input.stage === "email_left" && (!journey.signInOpenedAt || journey.emailSubmittedAt || journey.oauthStartedAt || journey.signedInAt || journey.bookedAt)) return false;
    await tx.pickupJourney.update({ where: { id }, data: {
      lastSeenAt: now,
      ...(input.userId && !journey.userId ? { userId: input.userId } : {}),
      ...(!journey.pickupClickedAt ? { pickupClickedAt: now } : {}),
      ...(["sign_in_opened", "email_submitted", "oauth_started"].includes(input.stage) && !journey.signInOpenedAt ? { signInOpenedAt: now } : {}),
      ...(input.stage === "email_submitted" ? { emailSubmittedAt: journey.emailSubmittedAt ?? now, emailLeftAt: null } : {}),
      ...(input.stage === "oauth_started" ? { oauthStartedAt: journey.oauthStartedAt ?? now, oauthProvider: input.provider, emailLeftAt: null } : {}),
      ...(input.stage === "signed_in" ? { signedInAt: journey.signedInAt ?? now, signInMethod: input.method, emailLeftAt: null } : {}),
      ...(input.stage === "booked" ? { bookedAt: journey.bookedAt ?? now, emailLeftAt: null } : {}),
      ...(input.stage === "email_left" ? { emailLeftAt: journey.emailLeftAt ?? now } : {}),
    } });
    return true;
  });
}
