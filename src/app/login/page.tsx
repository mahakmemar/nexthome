import { AuthForm } from "@/components/AuthForm";
import { safeNext } from "@/lib/redirect";

// Email verification creates new accounts without a password when mail is configured.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string }>;
}) {
  const { next, error, reset } = await searchParams;
  return <AuthForm next={next ? safeNext(next) : undefined} error={error} passwordReset={reset === "1"} />;
}
