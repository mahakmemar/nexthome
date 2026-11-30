import Link from "next/link";

export const metadata = { title: "Privacy | SwapCommunity" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-6 py-8 text-sm leading-relaxed">
      <Link href="/" className="underline">Back to SwapCommunity</Link>
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p>Last updated: November 29, 2026.</p>
      <p>SwapCommunity helps people give away and pick up items in their community.</p>
      <h2 className="text-xl font-semibold">Accounts and Google sign-in</h2>
      <p>When you sign in with Google, we receive your name, email address, and a Google account identifier. We use them to create your account and recognize you when you return. We do not request access to your Gmail, contacts, or Google Drive. Google access tokens are used during sign-in and are not saved in our database.</p>
      <p>If you use email and password, we store your email address and a password hash. We use an HttpOnly session cookie to keep you signed in. Your account name can appear with listings and pick-ups; your sign-in email and password hash are not included in public listing responses.</p>
      <h2 className="text-xl font-semibold">Listings and location</h2>
      <p>Listing descriptions, photos, pick-up locations, time slots, and reputation information may be visible to other visitors. Only include information you intend to share. Location searches may be sent to the geocoding services used by the app to find addresses.</p>
      <h2 className="text-xl font-semibold">Storage and backups</h2>
      <p>The app runs on Amazon Web Services. Database backups are stored privately in Google Cloud Storage. Account and listing information remains in the database until removed, and earlier information may remain in backups.</p>
      <h2 className="text-xl font-semibold">Contact and deletion requests</h2>
      <p>To ask about your information or request account or data deletion, contact <a className="underline" href="mailto:m.hariri@gmail.com">m.hariri@gmail.com</a>. Disconnecting SwapCommunity in your Google Account revokes its Google authorization; it does not by itself delete your SwapCommunity account.</p>
    </main>
  );
}
