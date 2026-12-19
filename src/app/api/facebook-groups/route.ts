import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { appUrl } from "@/lib/oauth";
import { facebookGroupInput, facebookGroupRemoval, facebookGroupSelection } from "@/lib/facebook-groups";
import { observeRoute } from "@/lib/observe-route";

const select = { id: true, name: true, url: true, isSelected: true } as const;
function respond(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}
function mutationAllowed(req: Request) {
  return req.headers.get("origin") === new URL(appUrl()).origin &&
    req.headers.get("content-type")?.split(";")[0].trim() === "application/json" &&
    req.headers.get("sec-fetch-site") !== "cross-site";
}
async function handleGET() {
  const user = await getSessionUser();
  if (!user) return respond({ error: "Sign in to see your saved groups." }, 401);
  try {
    const groups = await db.facebookGroup.findMany({ where: { userId: user.id }, select, orderBy: { createdAt: "asc" } });
    return respond({ groups });
  } catch { return respond({ error: "Couldn't load your groups. Please try again." }, 500); }
}
async function handlePOST(req: Request) {
  if (!mutationAllowed(req)) return respond({ error: "Invalid request. Refresh the page and try again." }, 403);
  const user = await getSessionUser();
  if (!user) return respond({ error: "Sign in to save a group." }, 401);
  const input = facebookGroupInput.safeParse(await req.json().catch(() => null));
  if (!input.success) return respond({ error: input.error.issues[0].message }, 400);
  try {
    const group = await db.facebookGroup.create({ data: { ...input.data, userId: user.id }, select });
    return respond({ group }, 201);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") return respond({ error: "This group is already saved." }, 409);
    return respond({ error: "Couldn't save the group. Please try again." }, 500);
  }
}
async function handleDELETE(req: Request) {
  if (!mutationAllowed(req)) return respond({ error: "Invalid request. Refresh the page and try again." }, 403);
  const user = await getSessionUser();
  if (!user) return respond({ error: "Sign in to remove a group." }, 401);
  const input = facebookGroupRemoval.safeParse(await req.json().catch(() => null));
  if (!input.success) return respond({ error: "Choose a saved group to remove." }, 400);
  try {
    const result = await db.facebookGroup.deleteMany({ where: { id: input.data.id, userId: user.id } });
    if (!result.count) return respond({ error: "Saved group not found." }, 404);
    return respond({ removed: true });
  } catch { return respond({ error: "Couldn't remove the group. Please try again." }, 500); }
}
async function handlePATCH(req: Request) {
  if (!mutationAllowed(req)) return respond({ error: "Invalid request. Refresh the page and try again." }, 403);
  const user = await getSessionUser();
  if (!user) return respond({ error: "Sign in to save your selected communities." }, 401);
  const input = facebookGroupSelection.safeParse(await req.json().catch(() => null));
  if (!input.success) return respond({ error: "Choose a saved group and a valid selection." }, 400);
  try {
    const changed = await db.facebookGroup.updateMany({ where: { id: input.data.id, userId: user.id }, data: { isSelected: input.data.isSelected } });
    if (!changed.count) return respond({ error: "Saved group not found." }, 404);
    const group = await db.facebookGroup.findFirst({ where: { id: input.data.id, userId: user.id }, select });
    if (!group) return respond({ error: "Saved group not found." }, 404);
    return respond({ group });
  } catch { return respond({ error: "Couldn't save your selection. Please try again." }, 500); }
}
export const GET = observeRoute("facebook.groups.list", "/api/facebook-groups", handleGET);
export const POST = observeRoute("facebook.groups.add", "/api/facebook-groups", handlePOST);
export const DELETE = observeRoute("facebook.groups.remove", "/api/facebook-groups", handleDELETE);
export const PATCH = observeRoute("facebook.groups.select", "/api/facebook-groups", handlePATCH);
