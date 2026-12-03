import { LoginForm } from "@/components/LoginForm";
import { safeNext } from "@/lib/redirect";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; reset?: string }>;
}) {
  const { next, error, reset } = await searchParams;
  return <LoginForm next={next ? safeNext(next) : undefined} error={error} passwordReset={reset === "1"} />;
}
