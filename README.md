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
