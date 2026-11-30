import Link from "next/link";

export const metadata = { title: "Privacy | SwapCommunity" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-6 py-8 text-sm leading-relaxed">
      <Link href="/" className="underline">Back to SwapCommunity</Link>
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p>Last updated: November 29, 2026.</p>
      <p>SwapCommunity helps people give away and pick up items in their community.</p>
      <h2 className="text-xl font-semibold">Accounts and social sign-in</h2>
      <p>When you sign in with Google, we receive your name, email address, and a Google account identifier. We use them to create your account and recognize you when you return. We do not request access to your Gmail, contacts, or Google Drive. Google access tokens are used during sign-in and are not saved in our database.</p>
      <p>When you choose Facebook sign-in, we request only your public profile. We store your name and Facebook app account identifier to create your account and recognize you on later visits. We do not request your Facebook email, friends, posts, or permission to publish anything. Facebook access tokens are used during sign-in and are not saved in our database.</p>
      <p>If you use email and password, we store your email address and a password hash. We use an HttpOnly session cookie to keep you signed in. Your account name can appear with listings and pick-ups; your sign-in email and password hash are not included in public listing responses.</p>
      <h2 className="text-xl font-semibold">Listings and location</h2>
      <p>Listing descriptions, photos, pick-up locations, time slots, and reputation information may be visible to other visitors. Only include information you intend to share. Location searches may be sent to the geocoding services used by the app to find addresses.</p>
      <h2 className="text-xl font-semibold">Storage and backups</h2>
      <p>The app runs on Amazon Web Services. Database backups are stored privately in Google Cloud Storage. Account and listing information remains in the database until removed, and earlier information may remain in backups.</p>
      <h2 id="deletion" className="text-xl font-semibold">Contact and deletion requests</h2>
      <p>To ask about your information or request account or data deletion, contact <a className="underline" href="mailto:m.hariri@gmail.com">m.hariri@gmail.com</a>. Disconnecting SwapCommunity in your Google Account revokes its Google authorization; it does not by itself delete your SwapCommunity account.</p>
      <p>For a Facebook data-deletion request, email us with the subject “SwapCommunity data deletion” and include your SwapCommunity display name and that you used Facebook sign-in. Do not send your password or access tokens. We will verify account ownership before removing the account and associated information. You can also remove SwapCommunity in Facebook&apos;s Apps and Websites settings to revoke Facebook access. Revoking access alone does not delete your SwapCommunity account; earlier copies of removed information may remain in private backups.</p>
    </main>
  );
}
