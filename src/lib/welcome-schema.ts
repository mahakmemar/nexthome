import { z } from "zod";
import { draftFieldsSchema } from "@/lib/ad-drafts";
import { adPriceSchema } from "@/lib/validation";

// Prepared ads deliberately have no pickup times; the recipient supplies them.
export const preparedAdSchema = draftFieldsSchema.omit({ timeSlots: true }).extend({
  title: z.string().trim().min(1).max(25),
  address: z.union([z.literal(""), draftFieldsSchema.shape.address]).default(""),
}).refine(data => adPriceSchema.safeParse(data).success, "Check the price");
export const welcomeCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email().max(254)]).default(""),
  items: z.array(preparedAdSchema).min(1).max(1000),
});
export const welcomeAccessSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  browserSecret: z.string().regex(/^[a-f0-9]{64}$/),
});
export const welcomeEditSchema = welcomeAccessSchema.extend({
  draftId: z.string().uuid(),
  expectedVersion: z.number().int().min(0).max(2147483647),
  data: preparedAdSchema,
});
export const welcomePublishSchema = welcomeAccessSchema.extend({
  expectedVersion: z.number().int().min(0).max(2147483647).default(0),
  timeSlots: z.array(z.array(z.string().max(64)).min(1).max(30)).max(1000),
  confirmed: z.literal(true),
});
export type PreparedAd = z.infer<typeof preparedAdSchema>;
export type WelcomeView = { account?: { name: string; email: string | null } | null; name: string; itemIds: string[]; draftVersion: number; items: PreparedAd[]; removedCount?: number; ads?: { id: string; title: string }[] };
