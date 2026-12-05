import { db } from "@/lib/db";

export const publicUserSelect = { id: true, name: true } as const;

export async function getSelfUser() {
  const existing = await db.user.findFirst({ where: { isSelf: true } });
  if (existing) return existing;
  return db.user.create({ data: { name: "You", isSelf: true } });
}
