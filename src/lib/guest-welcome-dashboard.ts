import { z } from "zod";
import { preparedAdSchema } from "@/lib/welcome-schema";
const itemsSchema = z.array(z.object({ id: z.string().uuid(), data: preparedAdSchema })).max(1000);

export function guestDraftItems(raw: string) {
  try {
    const parsed = itemsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch { return []; }
}
