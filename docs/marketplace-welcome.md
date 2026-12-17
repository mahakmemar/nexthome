# Prepared marketplace ads

Administrators open **Admin → Prepare welcome ads** (`/admin/welcome`). Enter the seller's name and email, the pickup address, and up to ten ads. Each initial photo starts a separate item; add up to five photos per item and fill the title, description, price and size. Pickup times are deliberately absent at this stage.

**Create welcome link** saves the private prepared drafts and returns a link to copy and send to the seller. The application does not send an invitation email or import/scrape another marketplace. The link is shown only when created, expires after seven days, and can be revoked from Recent invitations. Create another link if the original is lost; revoke the old one if it should stop working.

The recipient opens `/welcome#<secret>`, reviews all ad details, selects shared or separate pickup times, confirms the item information, and publishes. Opening/reviewing the link neither signs anyone in nor publishes. Publish first opens an inline account choice: Facebook, Google, or email. Email sends a six-digit sign-in code only after the guest chooses that option. OAuth returns to the same welcome flow with the reviewed pickup times preserved. The verified new or existing account claims the entire guest bundle in one transaction; no provisional guest User is created, and the invitation contact email does not restrict the chosen login. The success page contains individual ad links and My ads.

Only a hash of the invitation secret is stored. The fragment is removed from the address bar and is never sent as a URL/query to the application server. The current tab retains the access secret in session storage for sign-in/refresh; no invitation data is stored in global browser local storage. An atomic redemption prevents duplicate batches; recovery after a lost publish response requires the authenticated owner. A used link alone cannot start a new session. OAuth connection requires a same-origin POST, a signed browser handshake, and the same authenticated account at callback; an identity belonging to another account cannot be moved.

Prepared items are stored in WelcomeInvite, outside all public ad queries, until publication. Publication creates normal account-owned AdDraft records linked to their published Ads. Pending drafts aren't yet shown in a recipient's My ads because the guest has not yet chosen an authenticated identity. Editing prepared content currently means creating a replacement welcome link and revoking the old one.

Tests use isolated databases and simulated email only. No customer invitations are sent by tests.

## Admin access history

The Admin dashboard's **Guest users & welcome links** section lists every created invitation with pagination, all its prepared ads (expand a title for a private preview), publication status, linked account, and published ad links. Link IDs identify invitation records; secret welcome URLs remain shown only when created.

Successful guest `/api/welcome` reads record `firstOpenedAt` and `lastOpenedAt`; repeated reads preserve the first timestamp. Admin sessions/previews and landing-page HTML GETs don't count, and invalid/expired/revoked links don't record visits. A visit applies to the bundle of ads in that link. This is recorded browser access, not proof of the visitor's identity or that every ad was individually read. Older visits cannot be reconstructed; old invitations start with no recorded opens. No IP addresses or extra guest accounts are stored for this tracking.
