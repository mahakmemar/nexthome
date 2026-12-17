import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { appUrl } from "@/lib/oauth";
import { removeAdminAd, removeAdSchema, AdRemovalConflict } from "@/lib/admin-ad-removal";
import { observeRoute } from "@/lib/observe-route";

async function handleDELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (req.headers.get("origin") !== new URL(appUrl()).origin || req.headers.get("content-type")?.split(";")[0].trim() !== "application/json" || req.headers.get("sec-fetch-site") === "cross-site") return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const admin = await getSessionUser();
  if (!admin?.isAdmin) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = removeAdSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Confirm twice before removing this ad." }, { status: 400 });
  try { return NextResponse.json(await removeAdminAd(id, parsed.data), { headers: { "Cache-Control": "private, no-store" } }); }
  catch (error) {
    if (error instanceof AdRemovalConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ error: "Couldn't remove this ad. Please try again." }, { status: 500 });
  }
}
export const DELETE = observeRoute("admin.ad.remove", "/api/admin/ads/[id]", handleDELETE);
