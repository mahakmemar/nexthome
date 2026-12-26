import { NON_SEARCH_ROBOTS } from "@/lib/search-indexing";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/redirect";

export const metadata = { robots: NON_SEARCH_ROBOTS };

// Old links to /signup still work: there is one screen for both.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  redirect(next ? `/login?next=${encodeURIComponent(safeNext(next))}` : "/login");
}
