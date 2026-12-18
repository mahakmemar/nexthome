import { NextResponse } from "next/server";
import { marketplaceStoreUrl } from "@/lib/marketplace-store";
import { observeRoute } from "@/lib/observe-route";
export const dynamic = "force-dynamic";
async function handleGET() {
  return NextResponse.json({ url: marketplaceStoreUrl() }, { headers: { "Cache-Control": "no-store" } });
}
export const GET = observeRoute("marketplace.install", "/api/marketplace-helper/store", handleGET);
