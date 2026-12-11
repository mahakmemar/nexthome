import Link from "next/link";

export const metadata = { title: "Privacy | SwapCommunity" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-6 py-8 text-sm leading-relaxed">
      <Link data-observe="navigation" data-observe-target="navigation.navigate.1" href="/" className="underline">Back to SwapCommunity</Link>
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p>Last updated: December 11, 2026.</p>
      <p>SwapCommunity helps people give away and pick up items in their community.</p>
      <h2 className="text-xl font-semibold">Accounts and social sign-in</h2>
      <p>When you sign in with Google, we receive your name, email address, and a Google account identifier. We use them to create your account and recognize you when you return. We do not request access to your Gmail, contacts, or Google Drive. Google access tokens are used during sign-in and are not saved in our database.</p>
      <p>When you choose Facebook sign-in, we request only your public profile. We store your name and Facebook app account identifier to create your account and recognize you on later visits. We do not request your Facebook email, friends, posts, or permission to publish anything. Facebook access tokens are used during sign-in and are not saved in our database.</p>
      <p>If you use email and password, we store your email address and a password hash. We use an HttpOnly session cookie to keep you signed in. Your account name can appear with listings and pick-ups; your sign-in email and password hash are not included in public listing responses.</p>
      <h2 className="text-xl font-semibold">Listings and location</h2>
      <p>Listing descriptions, photos, public neighborhood or city labels, time slots and reputation information may be visible to other visitors. Public maps and distance labels use an approximate area. The exact address, precise coordinates, floor, item placement and door code are shared only with the seller and the buyer with the current booking. Access ends when that booking is cancelled, released or completed. Keep exact addresses and access instructions out of public descriptions and photos. Location searches may be sent to the geocoding services used by the app to find addresses.</p>
      <h2 className="text-xl font-semibold">Optional notifications and device location</h2>
      <p>If you choose “Notify me if available” on a booked listing, we store that choice with your account and listing. When it can be booked again, we show an account alert and may notify your enabled devices. You can stop availability alerts on the listing or dismiss an alert. Notifications do not reserve an item.</p>
      <p>If you enable notifications, we store this device&apos;s push subscription and associate it with your current sign-in to send message and booking alerts through your browser&apos;s push service. Alerts do not include message contents. You can turn notifications off in Account; signing out removes subscriptions for that sign-in.</p>
      <p>Location is optional. When you choose to use your current location, your device asks permission. Coordinates may be used in location searches and sent to the app&apos;s geocoding services to find nearby items or an address. We do not track your location in the background. You can enter an area or address manually instead.</p>
      <h2 className="text-xl font-semibold">App reliability and performance</h2>
      <p>We use Honeycomb to understand how the app works for visitors and fix problems. Diagnostic events include page and control names, action outcomes, request timings, browser errors, performance measurements, and broad browser and device categories. Signed-in activity is associated with your internal account identifier. An anonymous identifier stored for this browser tab connects activity during a visit. These diagnostics do not include passwords, sign-in tokens, typed field values, private message text, precise coordinates, or recordings of your screen.</p>
      <h2 className="text-xl font-semibold">Storage and backups</h2>
      <p>Administrators can see account creation dates, successful sign-in counts and the last sign-in time, listings posted by each account, listing audience counts, and anonymous browser IDs with their ads viewed and first/last visit times. Guest views count once per browser for each ad; repeat visits do not add views. Signed-in visits are associated with your account and can include repeat views. Guest visits use a random HttpOnly browser cookie that lasts up to one year. We store a hashed visitor identifier to recognize the same browser, without storing your IP address in listing analytics. Sellers viewing their own listings are excluded. Guest counts represent browsers, not verified people.</p>
      <p>The app and its private database backups use secure cloud services. Account and listing information remains in the database until removed, and earlier information may remain in backups.</p>
      <h2 id="deletion" className="text-xl font-semibold">Contact and deletion requests</h2>
      <p>To ask about your information or request account or data deletion, contact <a data-observe="navigation" data-observe-target="navigation.navigate.2" className="underline" href="mailto:support@theswapcommunity.com">support@theswapcommunity.com</a>. Disconnecting SwapCommunity in your Google Account revokes its Google authorization; it does not by itself delete your SwapCommunity account.</p>
      <p>For a Facebook data-deletion request, email us with the subject “SwapCommunity data deletion” and include your SwapCommunity display name and that you used Facebook sign-in. Do not send your password or access tokens. We will verify account ownership before removing the account and associated information. You can also remove SwapCommunity in Facebook&apos;s Apps and Websites settings to revoke Facebook access. Revoking access alone does not delete your SwapCommunity account; earlier copies of removed information may remain in private backups.</p>
    </main>
  );
}
