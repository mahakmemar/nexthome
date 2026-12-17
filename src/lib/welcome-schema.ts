import { z } from "zod";
import { draftFieldsSchema, MAX_BATCH_ITEMS } from "@/lib/ad-drafts";
import { adPriceSchema } from "@/lib/validation";

// Prepared ads deliberately have no pickup times; the recipient supplies them.
export const preparedAdSchema = draftFieldsSchema.omit({ timeSlots: true }).extend({
  title: z.string().trim().min(1).max(25),
}).refine(data => adPriceSchema.safeParse(data).success, "Check the price");
export const welcomeCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  items: z.array(preparedAdSchema).min(1).max(MAX_BATCH_ITEMS),
});
export const welcomeAccessSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  browserSecret: z.string().regex(/^[a-f0-9]{64}$/),
});
export const welcomePublishSchema = welcomeAccessSchema.extend({
  timeSlots: z.array(z.array(z.string().max(64)).min(1).max(30)).max(MAX_BATCH_ITEMS),
  confirmed: z.literal(true),
});
export type PreparedAd = z.infer<typeof preparedAdSchema>;
export type WelcomeView = { account?: { name: string; email: string | null } | null; name: string; items: PreparedAd[]; ads?: { id: string; title: string }[] };
