import Link from "next/link";
export const metadata = { title: "Marketplace helper privacy | SwapCommunity" };
export default function MarketplaceHelperPrivacy() {
  return <main className="mx-auto max-w-2xl space-y-5 px-5 pb-28 pt-6 text-sm leading-relaxed">
    <h1 className="text-2xl font-bold text-brand-navy">Marketplace helper privacy</h1>
    <p>Last updated: December 18, 2026. The publisher of this extension is SwapCommunity.</p>
    <h2 className="text-lg font-bold">What the helper handles</h2>
    <p>When you click Create Marketplace ad, the helper retrieves the selected ad’s public title, description, price, photos, public area and pickup links from SwapCommunity while you are signed in as its seller. It uses these details only to fill the Facebook Marketplace form you open. Exact pickup address, door codes, private coordinates, passwords, account tokens, messages and contact lists are not included.</p>
    <p>The helper checks the relevant Facebook fields so it can fill them and avoid overwriting existing text. It does not collect your Facebook password, cookies or account tokens. It does not track browsing history or use advertising or analytics services.</p>
    <h2 className="text-lg font-bold">Where the data goes and how long it stays</h2>
    <p>The selected listing is kept temporarily in browser session storage, assigned to its Marketplace tab. Access expires after fifteen minutes, and the record is removed when that tab closes or the browser exits. Photos are fetched from SwapCommunity and processed locally into JPEG files before being handed to Facebook’s upload field. Facebook may upload photos or save a draft as part of its own form behavior. Your final listing is published only when you choose to publish it in Facebook.</p>
    <p>The helper does not send listing data to a separate extension server, sell user data, use it for advertising, or transfer it for unrelated purposes. SwapCommunity’s server authenticates the seller before returning the listing. Data placed in Facebook’s form is handled by Facebook under its own policies.</p>
    <h2 className="text-lg font-bold">Browser permissions</h2>
    <p>Storage keeps the temporary listing and install intent. Scripting activates the helper on existing SwapCommunity tabs after installation, without reloading your ad. Site access is limited to SwapCommunity and the Facebook item-creation form. A separate developer build may also allow the community’s preview site.</p>
    <h2 className="text-lg font-bold">Your choices and contact</h2>
    <p>You can close the Marketplace tab, uninstall the extension, or choose manual sharing. The helper never submits or publishes for you. The temporary install intent contains only the selected ad ID and a timestamp; it is cleared once the helper is detected and ignored after ten minutes.</p>
    <p>For support or questions about information handled by the helper, contact <a data-observe="navigation" data-observe-target="navigation.navigate.2" href="mailto:support@theswapcommunity.com" className="underline">support@theswapcommunity.com</a>. SwapCommunity account data is covered by the <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/privacy" className="underline">main privacy policy</Link>.</p>
  </main>;
}
