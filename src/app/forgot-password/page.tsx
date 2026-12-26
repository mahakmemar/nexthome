import { NON_SEARCH_ROBOTS } from "@/lib/search-indexing";
import { ForgotPasswordForm } from "@/components/ForgotPasswordForm";

export const metadata = { robots: NON_SEARCH_ROBOTS };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
