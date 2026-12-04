import { redirect } from "next/navigation";
import { safeNext } from "@/lib/redirect";

// Old links to /signup still work: there is one screen for both.
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  redirect(next ? `/login?next=${encodeURIComponent(safeNext(next))}` : "/login");
}
