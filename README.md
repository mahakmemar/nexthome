This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Production at theswapcommunity.com

The app runs on the same EC2 server as Rinkside, as the separate `nexthome`
Docker Compose project under `/home/ec2-user/nexthome`. A dedicated Cloudflare
tunnel serves `theswapcommunity.com` and `www.theswapcommunity.com`; no host
ports are published. The tunnel token stays in the server-only `.env.tunnel`.

Every push to `main` runs lint, TypeScript and a production build in GitHub
Actions, then uploads the committed source and builds a native ARM64 image on
the server. Deployments are serialized. Prisma migrations run at startup, and
the new release must pass its database health check before `current` is updated.
The SQLite database lives in the persistent `nexthome_data` volume. Existing
databases are backed up before upgrades under `backups/<revision>.db`; startup
failure restores the previous app image. Schema rollback requires restoring the
database backup manually.

Actions secrets `DEPLOY_SSH_KEY` and `DEPLOY_KNOWN_HOSTS` hold a dedicated
deployment key and the server host key. The SSH key is restricted to `upload
<commit>` and `activate <commit>` commands through `scripts/deploy-gateway.sh`.
An administrator installs that gateway and `scripts/activate.sh` outside release
directories; update those server copies when changing deployment behavior.

For a manual deployment with the dedicated key, set `DEPLOY_SSH_KEY` and
`DEPLOY_KNOWN_HOSTS` to their local file paths, then run `bash scripts/deploy.sh`.
No local database, environment files, or demo seed data is deployed.

Hourly SQLite backups run independently of app deployments and upload to the
private `theswapcommunity-sqlite-backups` Google Cloud Storage bucket. See
[backup operations and restore instructions](ops/backup/README.md).

### Passwordless email sign-up

A new visitor choosing a pickup time can enter a new email and continue directly:
`POST /api/auth/signup-pickup` creates a passwordless account and session without
requiring email delivery. The chosen ad and time are preserved. Signup does not
book anything: the visitor reviews the selected time and taps Pick up to confirm.
Only after a successful booking do we offer optional password setup, with a
Not now choice. Setting the password keeps the booking confirmed.

Email alone never signs into or changes an existing account. The signup endpoint
only inserts a new unique email, including under concurrent requests; existing
password, passwordless, social and administrator accounts still require their
normal authentication. It validates the offered time and same-origin request,
rate limits attempts, and ignores client-supplied roles and account IDs. A new
pickup account's email has not been verified; signup is not proof of mailbox
ownership. No mail is sent during this signup or the inline password setup.

Outside pickup signup, email-code signup remains available when `RESEND_API_KEY`
and a verified `EMAIL_FROM` sender are configured, with the existing password
signup fallback otherwise. Returning passwordless users can use an emailed code
when delivery is configured, or a password they set after booking. Existing
password and social sign-in remain available.

Apply the `20261213000000_email_sign_in` migration before starting the new app.
Production deploys apply it automatically; it adds a challenge table and preserves
existing users, passwords and listings. Codes last 10 minutes, are browser-bound,
single use and limited to five guesses. Only keyed code hashes and hashed browser
secrets are stored. Requests have a database-backed one-minute email cooldown and
additional IP/email rate limits. Resending invalidates the previous challenge.
Expired challenge rows older than a day are pruned when another code is requested.
Delivery failure never creates an account or reports a successful send.

Use **simulate mode** to review the flow without sending mail. Codes are captured
in its private outbox at `/api/sim/outbox`, which is unavailable in normal mode.
The test suite uses disposable databases and mocked or captured mail.

### Unpublished ads

Posting goes from pickup times directly to Price, then Publish. **Save for later**
keeps the seller on Publish and saves the current draft in this browser, including
after the tab is closed. **My ads → Saved for later → Resume draft** reopens it.
There is one saved draft per browser; it is not synced across devices. Publishing
or choosing **Discard ad** removes the saved draft. Ordinary in-progress changes
are also kept in the current tab for reloads and sign-in.

### Facebook listing previews

Copied listing URLs include Open Graph metadata with the listing title,
description and first photo. Uploaded WebP cover photos have a public JPEG
preview at `/share-images/<photo-id>.jpg`, fitted inside 1200 × 630 pixels so
the whole photo remains visible. Changing the cover changes its preview URL.
Paused and missing ads do not expose listing details in share metadata.

Facebook caches previews. For a link shared before this feature or before a
cover change, use Meta's [Sharing Debugger](https://developers.facebook.com/tools/debug/)
and choose **Scrape Again** to refresh its cached preview. A preview does not
automatically replace the image in a post already published on Facebook.

### Google Analytics in Admin

The administrator-only `/admin` page includes GA4 active users, new users,
sessions, page views, engagement rate, daily page views, top pages, acquisition
channels and devices. Choose 7, 30 or 90 complete days through yesterday in the
property's reporting time zone. Reports are cached in server memory for five
minutes, including concurrent request deduplication. Google failures show an
inline error while the community dashboard remains available. Simulate mode
never requests Google Analytics.

Production website page-view tracking defaults to measurement ID `G-BCTXGYZPM4`.
Override it with `GA4_MEASUREMENT_ID`, or set that variable to an explicit empty
string to disable tracking.
It runs only in production on `theswapcommunity.com` or `www.theswapcommunity.com`;
development, simulate mode, localhost, preview hosts, Do Not Track and Global
Privacy Control are excluded. Only home, browse, public listing and privacy
pages are tracked. Events use generic page titles, omit query strings and
fragments, and sanitize referrers. Account, Admin, messaging, posting, editing and
authentication routes are excluded. Advertising signals are disabled.

**Before enabling the tag on the live site, turn off Enhanced Measurement for
this web stream in Google Analytics → Admin → Data streams → web stream.** The
app sends page views itself on public route changes. Google's automatic history,
form and search events must be disabled to avoid duplicate views or collecting
private URL and form information. See Google's [manual page-view guide](https://developers.google.com/analytics/devguides/collection/ga4/views).

If Google has upgraded the tag to a Tag Manager container, also open **Configure
tag settings → Settings → Manage automatic event detection**. Disable automatic
history, scroll, outbound click, form, video and download events, then **Submit →
Publish** the setting change. Turning off the stream's Enhanced Measurement alone
does not disable those container settings. Turn off **Allow user-provided data
capabilities** too. The app sets page-view and advertising defaults before loading
the tag because migrated containers can initialize before the in-page `config`
command. See Google's [initialization compatibility guide](https://support.google.com/analytics/answer/18411054).

To connect a property:

1. Create or select a Google Analytics 4 property for `theswapcommunity.com`.
   Confirm its web data stream is collecting website visits using the tracking
   setup above. Tracking starts after deployment and does not retroactively
   collect visits. The numeric **property ID** is separate from the web stream's
   `G-` measurement ID.
2. Enable the **Google Analytics Data API** in a Google Cloud project. Create a
   dedicated service account, then add its email under the Analytics property's
   **Property access management** with the **Viewer** role. Google sign-in
   credentials do not provide Analytics report access.
3. Set `GA4_PROPERTY_ID`, `GA4_CLIENT_EMAIL` and `GA4_PRIVATE_KEY` in the private
   server environment. The email and private key come from the service account
   JSON key. The key accepts actual newlines or escaped `\n`. Keep the downloaded
   key outside this repository. Never use `NEXT_PUBLIC_` for these settings.
4. Restart the app and open **Account → Admin dashboard → Google Analytics**.
   In production, Compose loads the private `.env.production` file with `env_file`; changes
   require recreating the app container. The key is only used on the server with
   Google's read-only Analytics scope.

New traffic may take 24–48 hours to appear. Google thresholds, sampling and
reporting limits are disclosed when supplied by the API. An empty report shows
zero traffic, while missing configuration and API errors show distinct states.
GA users and sessions differ from registered accounts and the app's own listing
view counts. Daily active user counts must not be summed into period totals.
See Google's [Analytics API quickstart](https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart).

Validate without Google credentials:
`node --import tsx --test tests/google-analytics.test.mts`.

### Private pickup details

Public ads show a seller-editable neighborhood or city and an approximate map.
Public distances use the same coarse grid as the map. The exact address,
coordinates, floor, placement and door code are returned only to the seller and
the buyer with the current active booking. Cancellation, expiry, reassignment or
completion removes buyer access on subsequent requests. Ad APIs use private,
non-stored responses and public pages receive sanitized ad data.

Address suggestions supply only locality fields for the separate public area.
Existing ads keep their private details and use the approximate map until the
seller adds a public label. Sellers should keep private information out of public
titles, descriptions, photos and the public area field.

### Booking availability waitlist

Booked ads show **Notify me if available** to other buyers. Signed-out visitors are
prompted to sign up or log in and return to the same ad. A signed-in user can join
once per ad or stop alerts; sellers and the current booked buyer cannot join.

Cancellation, automatic expiry and seller-reported no-shows record availability
alerts in the same database transaction as releasing the booking. Alerts wait
until an ad is public and has valid pickup times. Adding times or resuming an ad
also checks waiting users. The app shows account-scoped alerts with a link to book
and a dismiss action; enabled devices also receive a generic Web Push notification.
Alerts do not reserve an item. A competing booking hides stale alerts, and users
can opt in again on a later booking. Completing an ad never sends an availability
alert. Ad/user deletion cascades to waitlist entries.

Production checks expiry every minute with `ops/bookings/nexthome-release-missed.timer`.
Install its service in `/etc/systemd/system`, copy `release-missed.sh` into the
deployment `bin` directory and configure a persistent server-only `CRON_SECRET` in
`.env.production`. The runner reads the secret inside the container. Browser push
requires the existing persistent VAPID keys and the user's notification permission;
in-app alerts work without push permission.

### Seller pickup calendar

Account includes a private, date-grouped calendar for the signed-in seller's ads.
Booked items appear only at their agreed pickup time, with the buyer's name and a
link to the booking. Unbooked items show each valid offered time and an **Edit ad**
link. Saving or cancelling edits opened from the calendar returns to that calendar.
Times use Vancouver time and remain visible while their slot is in progress.
Paused and completed ads are omitted. Ads with no future times offer an edit link
to add times; bookings awaiting completion or with legacy times remain in a review
list until released or completed. The existing booking expiry and edit protections
apply. No other seller's calendar or a buyer's personal bookings are included.

### Editing, pausing and relisting ads

Sellers can offer up to **30 pickup time slots per listing**, across dates in
the 14-day booking window. Posting, editing, relisting and the server use the
same limit; the picker shows the count and prevents a 31st selection.

Sellers can use **Edit ad** from My ads or an ad's detail page to change its title,
description, photos, cover photo, price/payment direction and pick-up times. Edits
keep the existing ad ID, location, booking history and view counts. Photo uploads
must finish before saving; cancelling leaves the stored ad unchanged. Removing a
photo from an ad does not delete the shared upload file.

**Pause ad** hides an unbooked ad from Home, Ads and public API/detail links, and
prevents booking. It remains visible to its owner in My ads. Editing a paused ad
keeps it paused. **Resume ad** restores the public listing and removes expired
times. If none remain, the seller is prompted to add new times and buyers cannot
book until times are saved. Editing preselects valid saved times and hides expired
times; cancelling leaves saved selections unchanged. Admin statistics label paused
ads separately.

Booked ads cannot be edited or paused. Version checks prevent stale edits and
bookings from silently accepting changed details or prices. Older clients that
omit a version can only book an ad that has never been edited.

Completed ads offer **Relist ad**, which creates a new active ad with fresh times
and copies the chosen content and existing location/carrying details. The original
completed booking, messages, ratings and analytics are not moved or reset. Each
form uses a new UUID as the new ad ID so duplicate submissions/retries produce one
listing. No production records are altered by test scenarios.

Pickup days on ad details and the Account seller calendar are folded into date
headings with an arrow. Sellers
and visitors can expand each day independently. Returning from sign-in opens
the day containing the selected time; an already booked time stays visible.

### Admin dashboard

The pickup funnel shows 7/30/90-day cohorts of ad visits, Pick up clicks, sign-in
opens, accepted email continuations, Google/Facebook selections, successful
sign-ins and bookings, plus individual journeys (25 per page). Tracking starts
with this release; old view totals are not backfilled into journeys. One journey
is scoped to an ad and browser tab, with a new journey after 30 minutes idle.
Owners are excluded. Social and already-signed-in visitors can bypass email.
“Left before email” means an observed form exit or 30 minutes idle before email,
social sign-in or successful authentication. Counts can overlap. Ad pickup areas
are shown, without collecting visitor location. The separate funnel date range
is preserved by dashboard navigation; the community search does not filter it.

Only server-authenticated accounts supply names/emails; typed email values,
passwords and verification codes are never stored in journey records. Anonymous
steps use a keyed hash of the existing random HttpOnly visitor cookie. Signed,
browser-bound tokens connect first-party events and cannot authenticate users.
Client events cannot set account IDs or report sign-in/booking success. Auth and
booking remain available if tracking fails. The funnel is independent of Google
Analytics credentials and is restricted to administrators.

`/admin` is restricted to accounts with the server-managed `User.isAdmin` flag.
Authorized accounts have an **Admin dashboard** link in Account. Signed-out
visitors must log in; other accounts receive a 404 and no dashboard data.
There is no public endpoint or signup parameter for granting administrator access.

An operator can grant access to an existing account inside the running app:

```sh
docker compose -p nexthome exec -T app node prisma/admin-access.mjs grant owner@example.com
# To remove access:
docker compose -p nexthome exec -T app node prisma/admin-access.mjs revoke owner@example.com
```

The dashboard shows registered users, successful sign-in counts and last sign-in
times, ads per user, individual ads and their owners/status, total ad page views,
unique signed-in viewers and guest browsers. Tables are searchable and paginated.
Login and view history begins with this migration; existing sessions are not
backfilled, and a recorded sign-in does not mean that account is currently online.
New-account sign-ins count alongside password and OAuth sign-ins.

Ad views are recorded by a same-origin POST only when an ad detail page is visible,
so link prefetches do not count. Owner visits are excluded. Guest views count once
per ad/browser, including refreshes and other tabs. Existing repeat guest counts
are normalized to one per audience record by migration. Signed-in repeat visits
add views but retain one audience record per ad/account. The dashboard's unique
guest total counts browsers across all ads. Guest cookies last
up to one year; clearing cookies, changing browsers, or signing in after a guest
visit can cause one person to appear in more than one audience category. Guest
visitor keys are HMACs, with no analytics IP address stored. Deleting an ad removes
its audience records. Counts describe records still in the database.

The admin-only **Guest browser fingerprints** table lists those existing anonymous
HMAC identifiers, distinct ads viewed, first seen and last seen. Repeat visits
update the same browser row. Select an ads count to filter the ad table to that
browser's viewed ads. Browser rows are paginated and remain global when filtering
users or ads. These cookie-based IDs identify browsers rather than people;
clearing cookies creates a new ID. Raw visitor cookies are never displayed.

### Google sign-in

The production Google web client uses
`https://theswapcommunity.com/api/auth/google/callback`. The server-only
`/home/ec2-user/nexthome/.env.production` supplies `APP_URL`, a persistent
`SESSION_SECRET`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; releases link this
file and Compose loads it at runtime. Never put these credentials in source or
public browser environment variables. Google requests only `openid email profile`.
Provider identities are stored in `OAuthAccount`; an existing password account
with the same email is not automatically linked. Facebook remains unconfigured
until its separate app credentials are installed.

Facebook setup uses a Facebook Login app with the exact redirect
`https://theswapcommunity.com/api/auth/facebook/callback`. Install its
`FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` in the private server environment file
and recreate the app container. The Facebook integration uses Graph API v27.0,
requests only `public_profile`, and sends server-side app-secret proof. It stores
the provider ID and display name without requesting or saving a Facebook email.
The privacy and deletion-instructions URL is
`https://theswapcommunity.com/privacy#deletion`. Meta developer registration and
the app's dashboard publishing/access requirements must be complete before public
Facebook login can be enabled.

`node --import tsx --test tests/oauth.test.mts` checks PKCE, expiring signed state,
server-side token exchange, returning users and email collision protection against
a disposable migrated database. User uploads persist in `nexthome_uploads` across
container replacements, independently of the SQLite volume.

## Getting Started

### Browser and installed app layouts

Layout selection is automatic. Browser tabs fill the available width, up to 1200px,
with top navigation and wider page layouts from 768px. Smaller browser windows
use bottom navigation and stay responsive. Launching the installed app uses the
compact app layout, capped at 480px, with bottom navigation. Display-mode changes
are detected without reloading; iPhone and iPad Home Screen launches are supported.
No `LAYOUT` setting is needed; the `dev:desktop` scripts remain as aliases.

### Listing prices

The price step offers **My price** (0 means free) or **I pay for pick-up**
(a positive payment to the person collecting). Amounts use CAD and up to two
decimal places. The publish API accepts a non-negative `price` and optional
`priceMode` (`charge` by default, or `pay`). Payments for collection are stored
as negative `Ad.price` values and displayed as “Seller pays CAD …”.

### Photo suggestions (OpenAI)

When someone posts an item, the name and description step proposes text written from their photo
(`src/lib/describe-photo.ts`, OpenAI model `gpt-6.1-terra` via the Responses API). Set
`OPENAI_API_KEY` in the private production `/home/ec2-user/nexthome/.env.production` and recreate
the app container to enable it. Keep it out of source, build arguments and `NEXT_PUBLIC_*`
variables. Without a key the step shows "We couldn't write a suggestion" and people type their own.
Up to 3 photos per suggestion are sent to the OpenAI API. Simulate mode and the tests never call it.

### Honeycomb traces

Browser journeys, named API actions, server renders, outbound fetches and Prisma
operations are exported to Honeycomb using OTLP/HTTP in bounded batches. The service defaults to
`swapcommunity`. Set `HONEYCOMB_API_KEY` in the private production
`/home/ec2-user/nexthome/.env.production` and recreate the app container to enable
tracing; Compose already loads that file at runtime. Use an ingest key for the
desired Honeycomb environment. Keep it out of source, build arguments and
`NEXT_PUBLIC_*` variables. Alternatively set `HONEYCOMB_API_KEY_FILE` to a readable
secret file mounted in the container. No key means no exporter or network traffic.
`OTEL_SDK_DISABLED=true` also disables tracing.

Override `OTEL_SERVICE_NAME` if needed. For EU ingestion or a local collector, set
`OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` to the complete `/v1/traces` URL (this exporter
uses HTTP/JSON). `HONEYCOMB_DATASET` is needed only for Honeycomb Classic.
The exporter retains route templates, HTTP methods/status, database model and
operation names, timings and trace relationships. It also retains internal account
IDs, opaque visit/page IDs, static control names, wizard steps, action outcomes and
Web Vitals. It strips raw URLs, query strings, request headers, SQL, query arguments,
results, span events and exception text. It never exports typed fields, message
contents, email addresses, credentials, precise coordinates or DOM recordings.
Exporter failures do not fail requests. Pending batches get a best-effort flush
on server shutdown; an abrupt termination can lose the last batch.

Validate with `node --import tsx --test tests/*.test.mts`, `npm run lint`,
`npx tsc --noEmit` and `npm run test:observability`. The latter builds the app and
runs a real Chrome journey against a disposable database and local OTLP collector,
without using production credentials or sending test data to Honeycomb. Chrome is
required (`npx playwright install chrome`); the deployment workflow runs this check.
After enabling the ingest key and deploying, look for the `swapcommunity` dataset
in that key's Honeycomb environment.

#### Following a user's experience

Filter the dataset by `user.id` (the internal account ID) and inspect raw events in
timestamp order. Narrow to `session.id` for one browser-tab visit and
`browser.page_id` for one page. Open a `trace.trace_id` to follow an interaction's
browser request, server action and database operations in a waterfall.
Anonymous activity has `user.id=anonymous`; use `session.id` to distinguish visits.
The tab ID survives reloads and OAuth round trips through session storage.
The server signs diagnostic identity snapshots, which are separate from login
credentials. Queued events retain their original account identity across sign-in
and sign-out, and a browser-supplied account ID cannot override the signature.

| Question | Useful fields / spans |
| --- | --- |
| What did this person try? | `ui.click`, `ui.submit`, `ui.change`, `ui.control`, `ui.target`, `ui.page` |
| Did the action work? | Named server `app.action`, `app.outcome`, `http.response.status_code` |
| Where did posting stop? | `wizard.step`, `session.id`, `page.leave` |
| Was the app slow for them? | Span duration; `web.vital.name`, `web.vital.value`, `web.vital.rating` |
| What failed on their device? | `browser.error`, `browser.rejection`, `browser.resource_error`, `browser.offline`, `browser.request` |
| Did validation block them? | `ui.invalid`, `ui.feedback`, rejected API actions |
| Did location work? | `device.location`, outcome `success`, `denied`, `timeout`, `unsupported` or `error` |
| Did they receive a push? | `notification.send`, `notification.deliver`, `notification.recipient_id`, `push.attempted`, `push.delivered`, `push.provider` |
| Why did a booking disappear? | `booking.auto_release`, `affected.user.id`, `ad.id`, outcome |

API action names cover signup/login/logout, password changes and recovery, OAuth,
listing reads and publishing, booking/cancellation/on-the-way/completion, messages,
ratings/corrections, photo upload, geocoding, notifications and scheduled release.
Email sends and each automatic booking release have their own operation spans.
`app.outcome=rejected` represents an expected validation/auth/business-rule response;
`error` represents an exception, network failure or server failure. A click's
`observed` outcome records the attempt; consult the corresponding request/action
span for success. Background polls receive independent traces.

Core Web Vitals describe the original document: LCP, FCP, TTFB and INP are in
milliseconds; CLS is unitless. SPA route transitions also have navigation spans.
Web Vitals availability depends on the browser, and INP requires an interaction.
Diagnostic batches use a same-origin, size-limited, rate-limited endpoint; the
Honeycomb key stays on the server. Collection is unsampled, with a 200-event
browser queue and 2048-span server queue. Browser batches flush every three seconds
and on hide/unload. Offline sessions, blocked requests, throttling, full queues or
abrupt termination can leave gaps. The simulator's control API and health checks
use framework traces rather than product-action spans.

New API handlers should use `observeRoute`. New interactive controls need static
`data-observe` and `data-observe-target` labels registered in the shared vocabulary;
the coverage test enforces this so future features stay visible.

References: [Next.js instrumentation](https://nextjs.org/docs/app/guides/open-telemetry)
and [Honeycomb OTLP configuration](https://docs.honeycomb.io/send-data/opentelemetry).

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# Installable app, notifications and location

SwapCommunity exposes `/manifest.webmanifest`, branded app icons and `/sw.js` for home-screen installation. Home offers a dismissible setup guide; Account → **App, notifications & location** reopens it. iPhone/iPad guidance explains Safari → Share → Add to Home Screen and opening the installed icon before enabling push (iOS/iPadOS 16.4+).

Generate `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` once with `web-push.generateVAPIDKeys()` and keep both in the private production environment across deployments. `/api/notifications` exposes only the public key. Subscriptions belong to a browser sign-in, expire with its session, and are removed on sign-out. New messages and bookings send generic alerts without message bodies. The Account guide includes a device-specific test notification and an off switch.

Location is optional and requested only through an explicit action unless permission was already granted. Denial leaves manual area/address search available. No background location watch is used. The service worker caches only a neutral offline page and its icon; private pages and API responses are never cached.

Checks: `node --import tsx --test tests/*.test.mts`, `npm run lint`, `npm run build`, and `npx playwright test e2e/pwa.spec.ts e2e/posting.spec.ts e2e/journeys.spec.ts`.

### Import a Facebook Marketplace seller into guest drafts

`npm run marketplace:import` captures a seller profile, downloads available listings’
photos into this app’s upload storage, and prints a private welcome link. It never
sends a message or publishes an ad. The guest page offers Facebook sign-in only;
other sign-in pages continue to offer their usual options. Configure Facebook Login
before sharing welcome links.

Run from a full source checkout with `npm ci` (including dev dependencies),
against the intended application database and upload directory, with its
`SESSION_SECRET` and `APP_URL`. The production web image does not include this CLI;
run the source checkout on a host with access to those data paths. Schema setup: `npx prisma migrate deploy` and
`npx prisma generate`. Capture uses Playwright Chromium (`npx playwright install
chromium`), or installed Chrome with `--channel chrome`.

```sh
npm run marketplace:import -- \
  'https://www.facebook.com/marketplace/profile/61576827448389/' \
  --admin-id '<existing-admin-user-id>' --channel chrome
```

There is no review prompt. Only available listings are imported; sold/pending
listings are skipped. Unknown availability, missing required listing details, or unverified pagination
cause capture to fail before
creating a welcome link. This prevents a blocked or incomplete capture from being
reported as all of a seller’s ads. The adapter handles Facebook’s scrollable profile dialog, virtualized cards,
`canonical_listing` wrappers, streamed pagination and separate photo/detail data.
A readable Facebook browser session is required when public access is blocked.

Facebook may require sign-in. `--browser-dir /absolute/path/to/private-browser-dir`
opens a dedicated visible browser and waits up to five minutes for sign-in; reuse
that directory on later runs. Keep it outside the repository. No existing browser’s
cookies or saved credentials are read. If the profile redirects away, open the
profile in that dedicated browser and rerun after sign-in.

For capture on a desktop followed by import on the application host:

```sh
npm run marketplace:import -- '<seller-profile-url>' \
  --capture-only --output /tmp/seller-capture.json --channel chrome
# Transfer that file to the application host, then run there:
npm run marketplace:import -- --input /tmp/seller-capture.json \
  --admin-id '<existing-admin-user-id>'
```

The optional `--output` file contains source listing details and expiring Facebook
photo URLs; retry promptly. An existing output file is never overwritten. The
welcome URL is a private bearer link: share it only with the intended seller.

The listed city (for example, Surrey, BC) becomes the public area. No email is
required. To use a shared pickup location, pass `--pickup-address` and
`--public-area`; matching pickup-location lines are removed from descriptions.
Otherwise, the guest adds an exact pickup address through each ad’s Edit button
before publication, and chooses pickup times. Imported ads use size M until edited;
CAD prices are preserved. Captures retain original currencies; imports reject
non-CAD prices by default. Use `--skip-non-cad` to explicitly omit those listings,
or `--cad-price <listing-id>=<amount>` to set a specific listing’s CAD price without
changing the source capture. For example, `--cad-price 123456789=10` imports that
listing at CA$10 while retaining its original price in the capture. The app currently allows 25 title characters, 1,000
description characters and 15 photos per ad; excess content is trimmed with a
console notice. Bundles allow up to 1,000 ads and fail explicitly beyond that limit.

Repeated imports reuse the seller’s welcome link, renew its seven-day expiry and
add only unseen Facebook listing IDs. Existing draft edits remain intact; listings
that disappear or later sell on Facebook are not automatically removed. After a
batch is published, new listings open as a new private batch at the same link and
must be published by the account that claimed the earlier batch. Existing published
ads remain in that account. Revoked links are never revived by import. Failed
imports remove newly downloaded photos and leave the previous bundle unchanged.
