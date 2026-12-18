import Link from "next/link";
import { marketplaceStoreUrl } from "@/lib/marketplace-store";
export const dynamic = "force-dynamic";
export const metadata = { title: "Enable Facebook sharing | SwapCommunity", robots: { index: false, follow: false } };
export default function MarketplaceHelperPage() {
  const storeUrl = marketplaceStoreUrl();
  return <div className="mx-auto max-w-xl space-y-5 px-4 pb-28 pt-6">
    <p className="text-sm font-semibold text-brand-green">One-time setup · Desktop Chrome</p>
    <h1 className="font-display text-3xl font-bold text-brand-navy">Enable Facebook sharing</h1>
    <p className="text-base leading-relaxed text-neutral-700">Create a Facebook Marketplace listing from your ad without entering everything again.</p>
    <ol className="space-y-3">
      {[['Add to Chrome', 'Open the browser store and confirm Add extension.'], ['Return to your ad', 'We’ll detect the installation automatically. No refresh needed.'], ['Create Marketplace ad', 'Your details, pickup links and photos are filled in. Review and publish on Facebook.']].map(([title, detail], index) => <li key={title} className="flex gap-3 rounded-2xl border border-brand-border bg-white p-4"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-tint font-bold text-brand-navy">{index+1}</span><div><h2 className="font-bold text-brand-navy">{title}</h2><p className="mt-1 text-sm text-neutral-600">{detail}</p></div></li>)}
    </ol>
    {storeUrl ? <a data-observe="FacebookShare" data-observe-target="FacebookShare.install.6" href={storeUrl} target="_blank" rel="noopener noreferrer" className="block rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-center font-bold text-on-cta">Add to Chrome</a> : <div className="space-y-2"><button data-observe="FacebookShare" data-observe-target="FacebookShare.install.6" type="button" disabled className="w-full rounded-[var(--radius-btn)] bg-brand-pink px-4 py-3 text-center font-bold text-on-cta disabled:opacity-50">Add to Chrome</button><p role="status" className="text-sm text-neutral-600">Browser-store installation is coming soon. You can still share manually from your ad.</p></div>}
    <p className="text-sm text-neutral-600">The browser asks you to confirm installation once. Afterwards, use Create Marketplace ad whenever you want to share. Automatic filling works with Facebook in English; you stay in control of publishing.</p>
    <p className="text-sm text-neutral-600">Mobile users can use the manual Marketplace link from their ad.</p>
    <div className="flex flex-wrap gap-5"><Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/my-ads" className="inline-flex min-h-11 items-center font-semibold text-brand-blue underline">Back to My ads</Link><Link data-observe="navigation" data-observe-target="navigation.navigate.8" href="/marketplace-helper/privacy" className="inline-flex min-h-11 items-center text-sm text-brand-blue underline">Extension privacy</Link></div>
  </div>;
}
