import { NON_SEARCH_ROBOTS } from "@/lib/search-indexing";
import { AuthForm } from "@/components/AuthForm";
import { safeNext } from "@/lib/redirect";

export const metadata = { robots: NON_SEARCH_ROBOTS };

// Returning email users sign in with a one-time verification link.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string }>;
}) {
  const { next, error, reset } = await searchParams;
  return <AuthForm next={next ? safeNext(next) : undefined} error={error} passwordReset={reset === "1"} />;
}
