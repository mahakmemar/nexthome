import { z } from "zod";
import { MAX_PHOTOS } from "@/lib/photos";
import { INITIAL_WIZARD_DATA } from "@/lib/wizard";

export const MAX_BATCH_ITEMS = 10;
export const draftIdSchema = z.string().uuid();
export const draftFieldsSchema = z.object({
  title: z.string().trim().max(25),
  description: z.string().max(1000),
  photos: z.array(z.string().max(300)).min(1).max(MAX_PHOTOS),
  address: z.string().trim().min(3).max(500),
  publicArea: z.string().trim().max(120).default(""),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  timeSlots: z.array(z.string().max(64)).min(1).max(30),
  size: z.enum(["S", "M", "L", "XL"]).default("M"),
  price: z.number().min(0).max(1000000).default(0),
  priceMode: z.enum(["charge", "pay"]).default("charge"),
});
export const draftDataSchema = draftFieldsSchema.transform(data => ({ ...INITIAL_WIZARD_DATA, ...data, category: "GIVE_AWAY" as const }));
export const batchDraftSchema = z.object({
  items: z.array(z.object({ id: draftIdSchema, data: draftDataSchema })).min(1).max(MAX_BATCH_ITEMS),
}).refine(batch => new Set(batch.items.map(item => item.id)).size === batch.items.length, "Each item needs its own draft");
