import { NON_SEARCH_ROBOTS } from "@/lib/search-indexing";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";

export const metadata = { robots: NON_SEARCH_ROBOTS };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <ResetPasswordForm token={token ?? ""} />;
}
