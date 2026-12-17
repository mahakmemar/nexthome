import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import { currentTime } from "@/lib/now";
import { AdminWelcomeInvites } from "@/components/AdminWelcomeInvites";
export const metadata = { title: "Prepare welcome ads | SwapCommunity", robots: { index: false, follow: false } };
export default async function AdminWelcomePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin/welcome");
  if (!user.isAdmin) notFound();
  const invites = await db.welcomeInvite.findMany({ orderBy: { createdAt: "desc" }, take: 30, select: { id: true, name: true, email: true, expiresAt: true, redeemedAt: true, revokedAt: true } });
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 pb-28"><Link data-observe="AdminDashboard" data-observe-target="AdminDashboard.navigate.1" href="/admin" className="text-sm text-brand-blue underline">Admin dashboard</Link><header><h1 className="text-3xl font-bold">Prepare a guest’s ads</h1><p className="mt-2 text-neutral-600">Help someone bring their listings to SwapCommunity. Prepare their guest drafts, then let them review, choose pickup times, and sign in when they publish.</p></header><AdminWelcomeInvites invites={invites.map(invite => ({ id: invite.id, name: invite.name, email: invite.email, expiresAt: invite.expiresAt.toISOString(), status: invite.redeemedAt ? "Published" : invite.revokedAt ? "Revoked" : invite.expiresAt <= currentTime() ? "Expired" : "Pending" }))} /></main>;
}
