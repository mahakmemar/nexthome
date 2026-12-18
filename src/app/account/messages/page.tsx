import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountMessages } from "@/components/AccountMessages";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages | SwapCommunity", robots: { index: false, follow: false } };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/account/messages");
  const raw = Number((await searchParams).page ?? 1);
  const page = Number.isSafeInteger(raw) && raw > 0 && raw <= 100000 ? raw : 1;
  return <div className="mx-auto max-w-xl space-y-4 px-4 pb-28 pt-6">
    <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/account" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-navy">← Account</Link>
    <h1 className="font-display text-2xl font-bold text-brand-navy">Your messages</h1>
    <AccountMessages userId={user.id} full page={page} />
  </div>;
}
