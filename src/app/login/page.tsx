import { AuthForm } from "@/components/AuthForm";
import { safeNext } from "@/lib/redirect";

// Log in and sign up are the same screen: it asks for the email, then either the password or a new one.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string }>;
}) {
  const { next, error, reset } = await searchParams;
  return <AuthForm next={next ? safeNext(next) : undefined} error={error} passwordReset={reset === "1"} />;
}
