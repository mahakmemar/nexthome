import OpenAI, { APIError } from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { isSimulate } from "@/lib/sim/state";
import { readUpload, detectImageType } from "@/lib/uploads";
import { uploadNameFromUrl } from "@/lib/photos";

// Server-only. Looks at an item's photos and proposes a name and a description for the ad, which
// the person can edit. The photos (already cleaned of location data by the upload step) are sent
// to the OpenAI API for this, and only for this. The key is OPENAI_API_KEY (server-only).

export const SUGGESTION_MODEL = "gpt-6.1-terra";

export const TITLE_MAX = 25;
export const DESCRIPTION_MAX = 1000;

const Suggestion = z.object({
  size: z.enum(["S", "M", "L", "XL"]).describe("Approximate collection size: S fits in a bag, M fits in a car, L needs a van, XL needs a large vehicle. This is a suggestion for the seller to review."),
  title: z.string().describe(`A short, appealing and factual name for the item, at most ${TITLE_MAX} characters, e.g. "Oak bookshelf"`),
  description: z.string().describe("2 to 4 positive, inviting and factual sentences highlighting the item's visible features and useful qualities"),
});

export type Suggestion = { title: string; description: string; size: "S" | "M" | "L" | "XL" };
export type DescribeResult = { ok: true; suggestion: Suggestion } | { ok: false; reason: "no_photo" | "unavailable" };

const PROMPT = `Someone is listing an item on SwapCommunity, a neighbourhood site where people give away or sell things for pick-up. Look at the photo(s) of the item and propose the ad's name and description.

- Tone: positive, warm and inviting, like a helpful seller introducing a good find to its next owner. Focus on what makes the item appealing and useful.
- Name: short, appealing and specific (at most ${TITLE_MAX} characters), like "Oak bookshelf" or "Kids' blue bike". Keep condition judgments out of the name.
- Description: 2 to 4 natural sentences highlighting what it is, its visible colour, material, style and practical uses. Say if it looks like it needs a car or a van.
- Don't add speculative damage, wear or negative condition commentary such as "a bit damaged", "okay condition", "worn" or "may need repairs". Don't turn uncertain details into flaws. Mention a significant defect only if it is unmistakably visible, briefly and neutrally, without making it the focus.
- Stay factual: don't invent praise such as "perfect condition", "like new" or "fully working" when a photo cannot establish that.
- Only say what you can see. Don't guess brand, age, measurements or weight; the person will add those. If you can't tell, leave it out.
- No price, no contact details, no greetings.`;

/** Cuts to a length at a word boundary. */
function clip(text: string, max: number) {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[,;:\-–]$/, "");
}

export async function describePhotos(urls: string[]): Promise<DescribeResult> {
  const images: { data: string; media_type: "image/jpeg" | "image/png" | "image/webp" }[] = [];
  for (const url of urls.slice(0, 3)) {
    const name = uploadNameFromUrl(url);
    const file = name ? await readUpload(name) : null;
    const type = file ? detectImageType(file) : null;
    if (file && type) images.push({ data: file.toString("base64"), media_type: `image/${type}` });
  }
  if (images.length === 0) return { ok: false, reason: "no_photo" };

  // Simulate mode never calls the real service: tests must be fast, free and repeatable.
  if (isSimulate()) {
    return { ok: true, suggestion: { size: "M", title: "Simulated item", description: "A suggested description, written from the photo by the simulator." } };
  }

  try {
    const client = new OpenAI(); // reads OPENAI_API_KEY
    const response = await client.responses.parse({
      model: SUGGESTION_MODEL,
      store: false,
      max_output_tokens: 4000,
      text: { format: zodTextFormat(Suggestion, "suggestion") },
      input: [
        {
          role: "user",
          content: [
            ...images.map((i) => ({ type: "input_image" as const, detail: "auto" as const, image_url: `data:${i.media_type};base64,${i.data}` })),
            { type: "input_text" as const, text: PROMPT },
          ],
        },
      ],
    });
    // A refusal or an unreadable answer leaves output_parsed empty.
    if (!response.output_parsed) return { ok: false, reason: "unavailable" };
    return {
      ok: true,
      suggestion: {
        size: response.output_parsed.size,
        title: clip(response.output_parsed.title, TITLE_MAX),
        description: clip(response.output_parsed.description, DESCRIPTION_MAX),
      },
    };
  } catch (e) {
    // No credentials, rate limited, or the service is down: the person just writes it themselves.
    console.error("Describing the photo failed:", e instanceof APIError ? `${e.status} ${e.message}` : e);
    return { ok: false, reason: "unavailable" };
  }
}
