import { z } from "zod";

export type SavedFacebookGroup = { id: string; name: string; url: string };

const reserved = new Set(["feed", "discover", "create", "search", "joins", "you", "notifications"]);

/** Store only a Facebook group root, without tracking parameters or post IDs. No URL is fetched. */
export function normalizeFacebookGroupUrl(value: string): string | null {
  const input = value.trim();
  if (!input || input.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(input)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    if (!["facebook.com", "www.facebook.com", "m.facebook.com"].includes(url.hostname)) return null;
    const match = /^\/groups\/([a-zA-Z0-9._-]+)(?:\/.*)?$/.exec(url.pathname);
    const group = match?.[1].toLowerCase();
    if (!group || reserved.has(group)) return null;
    return `https://www.facebook.com/groups/${group}/`;
  } catch { return null; }
}

export const facebookGroupInput = z.object({
  name: z.string().trim().min(1, "Enter a group name.").max(100, "Keep the group name under 101 characters.")
    .refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Use a group name without line breaks."),
  url: z.string().trim().max(2048, "The group URL is too long.").transform((value, ctx) => {
    const normalized = normalizeFacebookGroupUrl(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "Enter a Facebook Group URL, such as https://www.facebook.com/groups/123456/." });
      return z.NEVER;
    }
    return normalized;
  }),
}).strict();

export const facebookGroupRemoval = z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/, "Choose a saved group to remove.") }).strict();
