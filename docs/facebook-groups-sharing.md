# Share to Facebook Groups

Sellers use **Share** on a published listing or their published cards in My ads. Paused ads and unpublished drafts have no share action; viewers cannot see the seller's controls. Published booked/completed items remain shareable, with their true status and an appropriate waitlist/view action in the copied text.

The modal builds a post from the listing title, public pickup area, description (up to280 Unicode characters), existing CAD price label or Free, pickup call to action and actual configured listing URL. Only `publicArea` is shared; an exact address, door code, access instructions and buyer details are never supplied to the formatter. Legacy listings without a public area say Local pickup. The textarea stays selectable if clipboard permission is unavailable.

**Copy post** reports clipboard success only. **Open Facebook post** opens Facebook’s share composer with the actual listing URL attached (`https://www.facebook.com/sharer/sharer.php?u=<encoded-listing-url>`). Sellers paste the copied post into Facebook’s message field; the message is not prefilled through URL parameters. Saved group shortcuts open the chosen group. Sellers select a group, paste and publish manually. There is no Meta API, automatic posting, Facebook authorization, browser extension or publishing automation.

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

`/api/facebook-groups` supports authenticated GET, POST `{name,url}` and DELETE `{id}`. Owner IDs come exclusively from the server session. Client-supplied owner fields are rejected. Deleting a missing or another user's group returns the same404. Mutation requests require same-origin JSON; cross-site requests are rejected.

Validation accepts Facebook/www/mobile group links and normalizes them to `https://www.facebook.com/groups/<id-or-slug>/`, stripping post paths, query strings and fragments. Other hosts, profiles, Marketplace, navigation-only group paths, credentials and nonstandard ports are rejected. The server never fetches these URLs. Validation does not check Facebook membership or whether a private group grants access.

## Verification

Unit coverage checks URL validation/normalization, owner-field rejection, copy formatting, free/paid/seller-paid prices, public-location-only data, Unicode truncation and non-active listing status. Browser/API coverage checks persisted add/remove across reloads and listings, cross-user isolation, anonymous access, cross-site mutations, duplicates, clipboard failure, storage retry, popup targets and existing first-photo previews. Facebook navigation is intercepted during automated tests; no posts are published. Release verification also applies the new migration to an isolated database with an existing user, checks preservation and exercises the actual native production image before deployment.
