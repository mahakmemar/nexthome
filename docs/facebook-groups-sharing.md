# Share to Facebook Groups

Available listing pages show sellers the highlighted **Find your item’s next neighbour** community card directly below the description and above pickup times. Its main **Share to Facebook communities** button opens the existing selector; **Share a Facebook post instead** is a smaller text link. Facebook sharing controls are visible only to the authenticated listing owner; buyers and signed-out visitors see no Facebook sharing CTA. Public listing URLs and Open Graph previews remain accessible. My ads retains its compact sharing controls.

The regular Facebook action copies the prepared post and opens Facebook's share composer directly in a new tab, using the same canonical public URL as the page metadata. The prepared post includes the item description and “Please use the available pickup times at the following link to arrange pickup.” followed by the listing URL. Sellers paste this text into Facebook; it is not automatically prefilled. A copy confirmation appears on SwapCommunity, with a selectable post and retry button if clipboard access is blocked. In My ads, **Choose Facebook communities** opens the same copy-post and favourite-groups modal. Drafts, paused, booked and completed listings have no sharing controls; deleted/missing listings return404. Unavailable listings receive generic noindex metadata without listing images or descriptions.

The modal builds a post from the listing title, public pickup area, description (up to 280 Unicode characters), existing CAD price label or Free, pickup call to action and actual configured listing URL. Only `publicArea` is shared; an exact address, door code, access instructions and buyer details are never supplied to the formatter. Legacy listings without a public area say Local pickup. The textarea stays selectable if clipboard permission is unavailable.

The modal has two numbered steps: **1 Copy post** shows a compact listing excerpt with **View full post** and an outlined **Copy post** button; **2 Select communities** shows remembered checkboxes. **Manage** reveals Open Group, Remove and Add group controls. The fixed footer contains the main **Continue to Facebook** action. It becomes available after copying (or explicitly confirming manual copying) and selecting at least one successfully saved community. Each click opens one selected group; the button then advances to **Next community**. Sellers paste and publish manually, then return for the next group. The header and footer stay visible while the body scrolls on small screens.

Clipboard failure expands and selects the complete post and offers **I've copied the post** to continue after manual copying. Reopening waits for outstanding preference saves before reloading choices. Each listing requires its own copy step. The modal has no generic Open Facebook post action. The regular Facebook link outside it retains the share composer with the canonical listing URL. There is no Meta API, automatic posting, Facebook authorization, browser extension or publishing automation.

## Storage and migration

Added Prisma model `FacebookGroup`, related to User with cascade deletion. `(userId,url)` is unique; a user's groups are reused across their listings and devices. Group names and links are private and responses are never cached. No existing user or listing data is rewritten.

Apply on an existing database:

```sh
npx prisma generate
npx prisma migrate deploy
npm run build
```

Migration: `20261219010000_saved_facebook_groups/migration.sql`. It creates the FacebookGroup table and two indexes. The existing production container runs `prisma migrate deploy` automatically before starting the app. No new environment variables, packages, Facebook API keys or OAuth setup are required. Run migrations against the database selected by DATABASE_URL; back it up before production deployment. Local simulation uses its separate simulate.db and can use the existing `npm run sim:db` command.

## API

`/api/facebook-groups` supports authenticated GET, POST `{name,url,isSelected?}`, PATCH `{id,isSelected}` and DELETE `{id}`. Owner IDs come exclusively from the server session. Client-supplied owner fields are rejected. Deleting a missing or another user's group returns the same 404. Mutation requests require same-origin JSON; cross-site requests are rejected.

Validation accepts Facebook/www/mobile group links and normalizes them to `https://www.facebook.com/groups/<id-or-slug>/`, stripping post paths, query strings and fragments. Other hosts, profiles, Marketplace, navigation-only group paths, credentials and nonstandard ports are rejected. The server never fetches these URLs. Validation does not check Facebook membership or whether a private group grants access.

## Verification

Unit coverage checks URL validation/normalization, owner-field rejection, copy formatting, free/paid/seller-paid prices, public-location-only data, Unicode truncation and non-active listing status. Browser/API coverage checks persisted add/remove across reloads and listings, cross-user isolation, anonymous access, cross-site mutations, duplicates, clipboard failure, storage retry, popup targets and existing first-photo previews. Facebook navigation is intercepted during automated tests; no posts are published. Release verification also applies the new migration to an isolated database with an existing user, checks preservation and exercises the actual native production image before deployment.


## Public previews and analytics

Each available listing's server-generated Open Graph metadata includes title plus public area, short description plus CAD/Free price and public pickup area, canonical URL, primary photo, website type and SwapCommunity site name. Exact pickup addresses and access instructions are never used in metadata. Legacy listings without a public area say Local pickup. A branded1200×630 JPEG at `/images/listing-share-fallback.jpg` covers missing/invalid image data. Uploaded primary photos keep the existing1200×630 public JPEG conversion endpoint. Next.js metadata streaming is disabled so tags appear in the initial HTML head for browsers and crawler agents alike. This means responses wait for metadata generation.

Composer clicks emit the GA4 recommended `share` event (`method: Facebook`, `content_type: listing`, `item_id: <listing-id>`) through the existing Google tag on public pages. Page URLs and referrers are sanitized; no post text, location, address, group names, email, or private URL parameters are sent. Existing observability click tracking is also reused. Do Not Track, Global Privacy Control, private routes, nonproduction hosts and absent/blocked Google tags suppress Google tracking without blocking sharing. A click measures opening the sharing interface, never successful publication. Facebook controls the destinations available to a user's account; cached previews of older shares may need refreshing in Facebook's Sharing Debugger.

No additional migration or environment setup is needed for public previews, fallback artwork, direct sharing or analytics. Existing saved-group migration requirements above still apply to installations predating that feature.

## Remembered community selections

**Choose Facebook communities** opens checkboxes for curated Vancouver suggestions and the user's saved groups. Checking a suggestion saves it privately to that account. Checked choices are remembered across reloads, listings and devices. Unchecking keeps a saved group but excludes it from the sharing list. Removing a saved suggestion returns it to its unchecked suggested state. Nothing posts automatically: the footer opens one selected group per click after the seller copies the prepared post so the seller can paste and publish on Facebook.

`FacebookGroup.isSelected` defaults to false, preserving existing favourites without selecting them on the user's behalf. Apply migration `20261219020000_facebook_group_selection` with the same Prisma generate/migrate commands above. PATCH `/api/facebook-groups` accepts exactly `{id,isSelected}` and enforces session ownership, same-origin JSON, strict boolean input, private/no-store responses, and indistinguishable missing/foreign IDs.

The public suggestion catalogue is `src/content/facebook-communities.ts`; it contains group names and canonical URLs only, with no membership information. The initial Vancouver, West Vancouver and North/West Vancouver entries were supplied by the site owner and resolved to canonical group URLs. Each remains unchecked until a user selects it. No Facebook membership data is fetched by the app.


Option A uses the existing brand colours, display font, component patterns and community dialog. The suggestion count comes from the curated catalogue, with no claim that users belong to those groups. The card appears only for the seller's available, unpaused listing. Community-selector clicks and regular Facebook-share clicks reuse the existing analytics helper and observability controls; opening an interface is never reported as successful publication. No additional migration, configuration or dependency is required for this layout.

The numbered modal redesign requires no additional migration, configuration or dependencies. Browser coverage includes sequential popup URLs, copy prerequisites, manual-copy confirmation, mobile footer visibility and reopening during preference saves.
