import Link from "next/link";
import { ArrowRightIcon, CalendarDaysIcon, CheckIcon } from "@heroicons/react/24/outline";
import { localLandingPages, LOCAL_GUIDES_REVIEWED, type LocalLandingPage as LandingData } from "@/content/local-landing-pages";
import { SEO_ORIGIN } from "@/lib/seo";

export function LocalLandingPage({ page }: { page: LandingData }) {
  const canonical = `${SEO_ORIGIN}/${page.slug}`;
  const structuredData = {
    "@context": "https://schema.org", "@graph": [
      { "@type": "WebPage", "@id": `${canonical}#page`, url: canonical, name: page.title, description: page.description, inLanguage: "en-CA", dateModified: LOCAL_GUIDES_REVIEWED,
        isPartOf: { "@type": "WebSite", name: "SwapCommunity", url: SEO_ORIGIN }, about: { "@type": "Place", name: `${page.city}, British Columbia, Canada` }, breadcrumb: { "@id": `${canonical}#breadcrumb` } },
      { "@type": "BreadcrumbList", "@id": `${canonical}#breadcrumb`, itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SEO_ORIGIN },
        { "@type": "ListItem", position: 2, name: page.label, item: canonical },
      ] },
    ],
  };
  const steps = page.intent === "find" ? [
    { title: "Find your next good thing", detail: "Browse the ads and check the price, contents and pickup neighbourhood." },
    { title: "Book a pickup time", detail: "Choose one of the seller’s available windows and plan to arrive on time." },
    { title: "Take it home", detail: "Meet for the booked pickup and give something useful a new home." },
  ] : [
    { title: page.intent === "sell" ? "Create your listing" : "List something to give away", detail: page.intent === "sell" ? "Add photos, useful details and your asking price in CAD." : "Add photos and a clear description, and set the item’s price to free." },
    { title: "Set your pickup times", detail: "Offer two-hour windows that work for your schedule." },
    { title: "Let someone book", detail: "The buyer chooses an available time, so you know when to expect them." },
  ];
  return <article className="mx-auto max-w-5xl px-4 pb-14 pt-6 desktop:px-8 desktop:pt-10">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    <nav aria-label="Breadcrumb" className="mb-7 text-xs text-neutral-500">
      <Link data-observe="LocalLanding" data-observe-target="LocalLanding.home.1" href="/" className="font-semibold text-brand-blue underline underline-offset-4">Home</Link><span aria-hidden="true" className="mx-2">/</span><span aria-current="page">{page.label}</span>
    </nav>
    <header className="mb-10 max-w-3xl">
      <p className="mb-3 text-[10px] font-bold tracking-[0.14em] text-brand-green uppercase">SwapCommunity · {page.city}</p>
      <h1 className="font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-brand-navy desktop:text-5xl">{page.heading}</h1>
      <div className="mt-5 space-y-3 text-sm leading-relaxed text-neutral-600 desktop:text-base">{page.intro.map(text => <p key={text}>{text}</p>)}</div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Link data-observe="LocalLanding" data-observe-target="LocalLanding.post.2" href="/post" className="inline-flex min-h-12 items-center justify-center gap-5 rounded-xl bg-brand-pink px-5 py-3 text-sm font-bold text-on-cta">{page.cta}<ArrowRightIcon aria-hidden="true" className="h-4 w-4" /></Link>
        <Link data-observe="LocalLanding" data-observe-target="LocalLanding.browse.3" href={page.browseFurniture ? "/ads?category=Furniture" : "/ads"} className="inline-flex min-h-12 items-center py-3 text-sm font-semibold text-brand-blue underline underline-offset-4">{page.browseFurniture ? "Browse furniture ads" : "Browse all ads"}</Link>
      </div>
    </header>
    <section aria-labelledby="local-examples-heading" className="mb-10">
      <h2 id="local-examples-heading" className="mb-4 text-2xl font-bold text-brand-navy">{page.examplesHeading}</h2>
      <div className="grid gap-3 desktop:grid-cols-2">{page.examples.map(example => <div key={example.title} className="rounded-xl border border-brand-border bg-background p-5"><h3 className="font-bold text-brand-navy">{example.title}</h3><p className="mt-2 text-sm leading-relaxed text-neutral-600">{example.detail}</p></div>)}</div>
    </section>
    <section aria-labelledby="local-pickup-heading" className="mb-10">
      <h2 id="local-pickup-heading" className="text-2xl font-bold text-brand-navy">{page.localHeading}</h2>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-neutral-600">{page.localIntro}</p>
      <div className="mt-5 grid gap-5 desktop:grid-cols-3">{page.tips.map(tip => <div key={tip.title} className="border-t border-brand-border pt-4"><h3 className="text-base font-bold text-brand-navy">{tip.title}</h3><p className="mt-2 text-sm leading-relaxed text-neutral-600">{tip.text}</p></div>)}</div>
    </section>
    <section aria-labelledby="how-it-works-heading" className="mb-10 rounded-2xl bg-[#edf4e7] p-5 desktop:p-7">
      <div className="flex items-center gap-3"><CalendarDaysIcon aria-hidden="true" className="h-6 w-6 shrink-0 text-brand-green" /><h2 id="how-it-works-heading" className="text-2xl font-bold text-brand-navy">Make pickups easier</h2></div>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#45624b]">{page.pickupText}</p>
      <ol className="mt-6 grid gap-5 desktop:grid-cols-3">{steps.map((step, index) => <li key={step.title}><span className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#bdcfb6] bg-white text-xs font-bold text-brand-green">{index + 1}</span><h3 className="font-bold text-brand-navy">{step.title}</h3><p className="mt-2 text-sm leading-relaxed text-[#45624b]">{step.detail}</p></li>)}</ol>
      <div className="mt-6 border-t border-[#ceddc6] pt-5"><h3 className="font-bold text-brand-navy">A waitlist for booked items</h3><p className="mt-2 text-sm leading-relaxed text-[#45624b]">If an item is already booked, interested people can join its waitlist. If a booking is cancelled or expires and the item becomes available again, they can receive an alert in SwapCommunity. An alert does not reserve the item; they return to the ad to book an available time.</p></div>
    </section>
    <section aria-labelledby="local-questions-heading" className="mb-10">
      <h2 id="local-questions-heading" className="mb-4 text-2xl font-bold text-brand-navy">Questions about {page.intent === "find" ? "free pickups" : page.intent === "sell" ? "selling locally" : "giving things away"}</h2>
      <div className="divide-y divide-brand-border rounded-xl border border-brand-border px-5">{page.faqs.map(faq => <details key={faq.question} className="py-4"><summary data-observe="LocalLanding" data-observe-target="LocalLanding.faq.6" className="cursor-pointer text-sm font-bold text-brand-navy">{faq.question}</summary><p className="mt-3 text-sm leading-relaxed text-neutral-600">{faq.answer}</p></details>)}</div>
    </section>
    <section aria-labelledby="local-resources-heading" className="mb-10">
      <h2 id="local-resources-heading" className="mb-4 text-xl font-bold text-brand-navy">Useful local resources</h2>
      {page.resources.map(resource => <div key={resource.href} className="mt-3"><a data-observe="LocalLanding" data-observe-target="LocalLanding.resource.4" href={resource.href} rel="external" className="text-sm font-semibold text-brand-blue underline underline-offset-4">{resource.title}</a><p className="mt-2 text-sm leading-relaxed text-neutral-600">{resource.text}</p></div>)}
    </section>
    <section aria-labelledby="local-related-heading" className="border-t border-brand-border pt-7">
      <h2 id="local-related-heading" className="mb-4 text-xl font-bold text-brand-navy">More local selling and giveaway guides</h2>
      <nav aria-label="Related local guides" className="grid gap-3 desktop:grid-cols-2">{localLandingPages.filter(related => related.slug !== page.slug).map(related => <Link data-observe="LocalLanding" data-observe-target="LocalLanding.related.5" key={related.slug} href={`/${related.slug}`} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-brand-border px-4 py-3 text-sm font-semibold text-brand-navy hover:bg-background">{related.label}<ArrowRightIcon aria-hidden="true" className="h-4 w-4 shrink-0" /></Link>)}</nav>
    </section>
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4"><Link data-observe="LocalLanding" data-observe-target="LocalLanding.post.2" href="/post" className="inline-flex min-h-12 items-center gap-3 rounded-xl bg-brand-pink px-5 py-3 text-sm font-bold text-on-cta"><CheckIcon aria-hidden="true" className="h-4 w-4" />{page.cta}</Link><p className="text-xs text-neutral-500">Local guide · Reviewed December 18, 2026</p></div>
  </article>;
}
