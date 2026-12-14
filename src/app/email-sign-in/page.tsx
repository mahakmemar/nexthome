import type { Metadata } from "next";
import { EmailLinkSignIn } from "@/components/EmailLinkSignIn";

export const metadata: Metadata = { title: "Email sign-in | SwapCommunity", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function EmailSignInPage() {
  return <EmailLinkSignIn />;
}
