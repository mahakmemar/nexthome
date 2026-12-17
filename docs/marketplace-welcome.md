# Prepared marketplace ads

Administrators open **Admin → Prepare welcome ads** (`/admin/welcome`). Enter the seller's name and email, the pickup address, and up to ten ads. Each initial photo starts a separate item; add up to five photos per item and fill the title, description, price and size. Pickup times are deliberately absent at this stage.

**Create welcome link** saves the private prepared drafts and returns a link to copy and send to the seller. The application does not send an invitation email or import/scrape another marketplace. The link is shown only when created, expires after seven days, and can be revoked from Recent invitations. Create another link if the original is lost; revoke the old one if it should stop working.

The recipient opens `/welcome#<secret>`, reviews all ad details, selects shared or separate pickup times, confirms the item information, and publishes. Opening/reviewing the link neither signs anyone in nor publishes. Publishing creates the passwordless account and all ads in one database transaction. An existing email requires that account's authenticated session; an invitation never signs into an existing account. The success page contains individual ad links and optional password, Google and Facebook connection actions. Normal email-link sign-in remains available.

Only a hash of the invitation secret is stored. The fragment is removed from the address bar and is never sent as a URL/query to the application server. The current tab retains the access secret in session storage for sign-in/refresh; no invitation data is stored in global browser local storage. An atomic redemption prevents duplicate batches; recovery after a lost publish response is limited to the publishing browser for ten minutes or the authenticated owner. A used link alone cannot start a new session. OAuth connection requires a same-origin POST, a signed browser handshake, and the same authenticated account at callback; an identity belonging to another account cannot be moved.

Prepared items are stored in WelcomeInvite, outside all public ad queries, until publication. Publication creates normal account-owned AdDraft records linked to their published Ads. Pending drafts aren't yet shown in a recipient's My ads because the recipient account may not exist. Editing prepared content currently means creating a replacement welcome link and revoking the old one.

Tests use isolated databases and simulated email only. No customer invitations are sent by tests.
