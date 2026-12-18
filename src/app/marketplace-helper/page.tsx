import Link from "next/link";
export const metadata = { title: "Install Marketplace automatic filling | SwapCommunity", robots: { index: false, follow: false } };
export default function MarketplaceHelperPage() {
  return <div className="mx-auto max-w-xl space-y-5 px-4 pb-28 pt-6">
    <h1 className="font-display text-2xl font-bold text-brand-navy">Automatic Marketplace filling</h1>
    <p className="text-sm leading-relaxed text-neutral-700">Install the helper once in desktop Chrome or Edge. It opens Facebook and fills your title, price and description, including your app and ad links. It also sends up to ten photos to Facebook’s upload field. You review the listing and publish it yourself.</p>
    <a data-observe="FacebookShare" data-observe-target="FacebookShare.download.8" href="/downloads/swapcommunity-marketplace-helper.zip" download className="block rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-center font-bold text-on-cta">Download desktop helper</a>
    <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed text-neutral-700">
      <li>Download and unzip the helper into a folder you will keep on your computer.</li>
      <li>In Chrome, open <code>chrome://extensions</code>. In Edge, open <code>edge://extensions</code>.</li>
      <li>Enable Developer mode, choose <strong>Load unpacked</strong>, and select the unzipped <strong>swapcommunity-marketplace-helper</strong> folder containing <code>manifest.json</code>.</li>
      <li>Refresh SwapCommunity. Open your ad’s <strong>Share on Facebook</strong> dialog. It should say <strong>Desktop helper connected</strong>.</li>
      <li>Click <strong>Open Facebook and fill listing</strong>. Sign into Facebook if asked and use Facebook in English. The helper fills the new item form.</li>
      <li>Check the helper’s status, photos, currency, category, condition and location. Publish in Facebook when ready.</li>
    </ol>
    <p className="text-sm text-neutral-600">The helper works in desktop Chrome and Edge. Mobile browsers and the mobile PWA use the manual sharing link. This is an unpacked extension, so updates require replacing its folder and pressing Reload on the extensions page.</p>
    <p className="text-sm text-neutral-600">It runs on SwapCommunity, this community’s preview site, and Facebook’s item-creation form. It transfers only the listing you select; it never submits or publishes. Prepared details expire after fifteen minutes and are discarded when the Marketplace tab or browser closes.</p>
    <Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/my-ads" className="inline-flex min-h-11 items-center font-semibold text-brand-blue underline">Back to My ads</Link>
  </div>;
}
