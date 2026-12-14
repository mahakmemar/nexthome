import { cookies, headers } from "next/headers";
import { recordPickupStage, type PickupSignInMethod, type PickupStage } from "@/lib/pickup-funnel";

/** Analytics failure must never prevent sign-in or a successful booking. */
export async function trackPickupFromRequest(stage: PickupStage, options: {
  userId?: string; method?: PickupSignInMethod; provider?: "google" | "facebook"; token?: string; adId?: string;
} = {}) {
  try {
    const token = options.token ?? (await headers()).get("x-swap-pickup-journey");
    const visitor = (await cookies()).get("ad_visitor")?.value;
    if (!token || !visitor) return false;
    return await recordPickupStage({ ...options, stage, token, visitor });
  } catch { return false; }
}
