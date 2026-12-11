import { z } from "zod";
import { adPriceSchema } from "@/lib/validation";
import { validatePhotoUrls } from "@/lib/uploads";
import { validateOfferedSlots } from "@/lib/slots";

export const adEditSchema = adPriceSchema.and(z.object({
  title: z.string().trim().min(1, "Enter a title").max(100, "Keep the title under 100 characters"),
  description: z.string().trim().max(1000, "Keep the description under 1000 characters"),
  publicArea: z.string().trim().max(120, "Keep the public area under 120 characters").optional(),
  photos: z.array(z.string()),
  timeSlots: z.array(z.string()),
  expectedVersion: z.number().int().nonnegative(),
}));

export async function validateAdEdit(body: unknown) {
  const result = adEditSchema.safeParse(body);
  if (!result.success) return { error: result.error.issues[0]?.message ?? "Check the ad details" };
  const photos = await validatePhotoUrls(result.data.photos);
  if (!photos.ok) return { error: photos.error };
  const slots = validateOfferedSlots(result.data.timeSlots);
  if (!slots.ok) return { error: slots.error };
  const price = result.data.priceMode === "pay" ? -result.data.price : result.data.price;
  return { data: {
    title: result.data.title, description: result.data.description,
    ...(result.data.publicArea !== undefined ? { publicArea: result.data.publicArea || null } : {}),
    photos: JSON.stringify(photos.photos), timeSlots: JSON.stringify(slots.slots),
    price, serviceFee: 0, total: price,
  }, expectedVersion: result.data.expectedVersion };
}
