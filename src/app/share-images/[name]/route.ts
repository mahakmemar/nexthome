import sharp from "sharp";
import { isUploadName } from "@/lib/photos";
import { readUpload } from "@/lib/uploads";

// Facebook needs a public image URL it can fetch without login or JavaScript.
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const uploadName = name.replace(/\.jpg$/, ".webp");
  if (!name.endsWith(".jpg") || !isUploadName(uploadName)) return new Response("Not found", { status: 404 });
  const source = await readUpload(uploadName);
  if (!source) return new Response("Not found", { status: 404 });
  try {
    const image = await sharp(source, { limitInputPixels: 40_000_000 }).rotate()
      .resize(1200, 630, { fit: "contain", background: "#f3f4f6" })
      .flatten({ background: "#f3f4f6" }).jpeg({ quality: 85 }).toBuffer();
    return new Response(new Uint8Array(image), { headers: {
      "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    } });
  } catch { return new Response("Image unavailable", { status: 404 }); }
}
