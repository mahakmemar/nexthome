# Local search pages and Google Search Console

The owner authorized production publication of these six guides on December 18, 2026. Header A was initially kept local for review, then authorized for production when the owner confirmed it should be on the live website. The sitemap is an explicit public-page allowlist; posting, account and My ads routes additionally carry noindex/nofollow metadata. Existing ownership checks still protect drafts and private welcome links.

## Pages

- `/give-away-vancouver`: household decluttering, neighbourhood detail and separate ads for separate items.
- `/sell-used-items-vancouver`: model/accessory details, asking prices and prepared local buyers.
- `/free-stuff-north-vancouver`: buyer travel planning, checking free prices and booked-item availability alerts.
- `/give-away-furniture-vancouver`: dimensions, doors/elevators, carrying and assembly arrangements.
- `/sell-furniture-vancouver`: item/set pricing, furniture fit and payment versus pickup booking.
- `/give-away-west-vancouver`: neighbourhood-specific travel preparation and a local donation alternative.

Each route has its own title, description, H1, canonical, Open Graph/Twitter metadata, example items, local pickup advice, FAQs, official local resources, create-listing action and links to the other guides. They share a layout, not copied city-swapped content. Examples are editorial guidance, not invented inventory. Structured data describes a WebPage and breadcrumbs; it does not invent a physical shop, product offers, customer reviews or stock.

Waitlists are for booked items, not individual times. Alerts are in SwapCommunity, with optional browser notifications. Joining a waitlist does not reserve an item. Booking a priced item does not process payment. Wording follows the existing app behavior.

## Indexing configuration

- Canonicals and sitemap URLs always use `https://theswapcommunity.com`.
- `/sitemap.xml` contains the home page, All ads and the six guides. Only the actual guide review date is used as last-modified; it does not change on every request.
- `/robots.txt` points to the sitemap on production. Account, admin, posting, authentication, guest, API and design-preview paths are excluded from crawling.
- Local/Tailscale, simulation and non-production environments use `Disallow: /` and inherited `noindex, nofollow` metadata. The local sitemap is available for review, but must not be submitted to Google.
- Production indexing is enabled only with `NODE_ENV=production`, `SIMULATE` not `1`, and `APP_URL=https://theswapcommunity.com` (a trailing slash is accepted).
- Root metadata supports `GOOGLE_SITE_VERIFICATION`. Use only the actual `content` value of Google's HTML tag. Leave it blank until Google issues one; never use a placeholder in production.

## Finish Search Console setup

The owner supplied Google’s HTML verification file. It was published by itself, separately from the local landing-page/header work:

- Source: `public/google05f5a4d09b2baa27.html`.
- Public verification URL: https://theswapcommunity.com/google05f5a4d09b2baa27.html
- File-only release: `dafc47d304e2dcbdb5f4ed28804556044f8de81e`.
- All53 original bytes were preserved; ordinary, Google-Site-Verification and Googlebot user agents receive200 and the exact original content.
- Keep this file after verification and in future deployments. The temporary uploaded filename was a UUID; Google requires the filename stated inside the file.

1. In the owner’s Search Console account, open the URL-prefix property `https://theswapcommunity.com/` and click Verify for the HTML-file method. The file being publicly accessible is not a claim that Google has already verified the property. We cannot currently use an authenticated owner browser/account to press that button.
2. Reuse an existing verified property if appropriate. A Domain property is another option if the owner prefers DNS verification; the supplied HTML file is for the URL-prefix method.
3. After the six pages and sitemap are publicly released, submit `https://theswapcommunity.com/sitemap.xml` under Sitemaps. Check Google’s fetch status. Submit only after the public sitemap returns200.
4. Use URL Inspection on each public guide, check the canonical/indexing status, and request indexing where appropriate. Submission and technically valid pages do not guarantee indexing or a ranking.
5. Review Performance by page/query and Page indexing after Google has had time to crawl. Search Console data and GA4 traffic reports measure different things.

The optional `GOOGLE_SITE_VERIFICATION` metadata hook is available if HTML-tag verification is chosen in the future; it is not needed for the owner’s supplied HTML-file method. It remains blank. Runtime configuration was tested only in an isolated server with a test token; no placeholder tag is published.

The existing production Analytics service-account connection returned403/SERVICE_DISABLED for Search Console on December18,2026. Enabling the API also returned403: the service account lacks serviceusage.services.enable. The owner must enable searchconsole.googleapis.com in project356874958570 (theswapcommunity) and grant swapcommunity-analytics-reader@theswapcommunity.iam.gserviceaccount.com Full access on the verified property. This does not prove whether an owner property already exists. No connected Search Console tools or usable authenticated local-browser connection were available. No Search Console account changes, property-verification confirmation or sitemap submission have been claimed or performed. The file answers the earlier request for a verification method; do not ask the owner for an HTML meta tag again.

If future programmatic reporting is wanted, enable the Search Console API for the relevant Google Cloud project and grant a suitable service account access to the verified property in Search Console. This is separate from Analytics access. Use OAuth/service-account credentials, not a generic API key. Do not publish private keys in application pages, logs or this document.

## Sources checked December18,2026

- Helpful content: https://developers.google.com/search/docs/fundamentals/creating-helpful-content
- Sitemap guidance: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- Ownership verification: https://support.google.com/webmasters/answer/9008080
- Search Console API authentication: https://developers.google.com/webmaster-tools/v1/sites/list
- Vancouver reuse resources: https://vancouver.ca/green-vancouver/share-reuse-and-repair.aspx
- Lonsdale Quay information: https://www.translink.ca/schedules-and-maps/station/lonsdale-quay/schedule
- West Vancouver donation information: https://www.westvancouver.ca/parks-recreation/facilities/seniors-activity-centre-gift-shop
