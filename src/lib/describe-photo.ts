import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { isSimulate } from "@/lib/sim/state";
import { readUpload, detectImageType } from "@/lib/uploads";
import { uploadNameFromUrl } from "@/lib/photos";

// Server-only. Looks at an item's photos and proposes a name and a description for the ad, which
// the person can edit. The photos (already cleaned of location data by the upload step) are sent
// to the Anthropic API for this, and only for this.

export const TITLE_MAX = 25;
export const DESCRIPTION_MAX = 1000;

const Suggestion = z.object({
  title: z.string().describe(`A short name for the item, at most ${TITLE_MAX} characters, e.g. "Oak bookshelf"`),
  description: z.string().describe("2 to 4 plain sentences describing the item for someone deciding whether to pick it up"),
});

export type Suggestion = { title: string; description: string };
export type DescribeResult = { ok: true; suggestion: Suggestion } | { ok: false; reason: "no_photo" | "unavailable" };

const PROMPT = `Someone is listing an item on SwapCommunity, a neighbourhood site where people give away or sell things for pick-up. Look at the photo(s) of the item and propose the ad's name and description.

- Name: short and specific (at most ${TITLE_MAX} characters), like "Oak bookshelf" or "Kids' blue bike".
- Description: 2 to 4 plain sentences. Say what it is, its colour and material, and its visible condition (mention marks or wear you can see). Say if it looks like it needs a car or a van.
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
    return { ok: true, suggestion: { title: "Simulated item", description: "A suggested description, written from the photo by the simulator." } };
  }

  try {
    const client = new Anthropic();
    const response = await client.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(Suggestion) },
      messages: [
        {
          role: "user",
          content: [...images.map((i) => ({ type: "image" as const, source: { type: "base64" as const, ...i } })), { type: "text" as const, text: PROMPT }],
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return { ok: false, reason: "unavailable" };
    return {
      ok: true,
      suggestion: {
        title: clip(response.parsed_output.title, TITLE_MAX),
        description: clip(response.parsed_output.description, DESCRIPTION_MAX),
      },
    };
  } catch (e) {
    // No credentials, rate limited, or the service is down: the person just writes it themselves.
    console.error("Describing the photo failed:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return { ok: false, reason: "unavailable" };
  }
}
