# Reviewer instructions draft

1. Install the uploaded store package in desktop Chrome. Use Facebook in English.
2. Sign into a publisher-provided SwapCommunity test account with a published, non-paused item. The publisher must supply a dedicated reviewer identity through the dashboard's private test-instructions field; no real customer identity or credentials are included in the package.
3. Open My ads, Share on Facebook. If the helper was just installed while this dialog was open, detection is automatic. Otherwise opening the dialog checks for it.
4. Click Create Marketplace ad. A new Facebook Item for sale tab opens, bound to that exact selected ad. Sign into Facebook if needed with the reviewer's own eligible account.
5. The helper fills Title, Price and Description (including the ad link and app link) and transfers up to ten photos. Confirm the helper status and photo uploads. No final publication is necessary for testing.
6. Check that Next and Publish were not clicked. Close the draft without publishing if you do not want Facebook to retain it. Facebook can autosave its own form/draft/photo uploads independently.

Restrictions: this code does not provide or bypass Facebook account eligibility, login, rate limits or access controls. Currency, category, condition, location and final publication are reviewed by the seller. Nonempty conflicting values cause a visible stop. Missing/non-English form labels produce guidance rather than writes to guessed controls.

Automated validation uses the actual extension with a local app and intercepted Facebook React fixture; it is not proof of compatibility with a signed-in live Facebook account. A final live verification by an authorized account is outstanding before submission. The publisher must also replace these instructions' account-access placeholder with actual private test-access instructions.

Submission checklist:
- Publisher account registered/signed in, identity/contact verified.
- Store ZIP root contains manifest.json and128px icon.
- Listing copy, screenshot, privacy/data disclosures reviewed.
- Dedicated reviewer access and live Facebook compatibility checked.
- Upload ZIP; submit for review with deferred publication.
- Obtain real listing URL after approval; configure MARKETPLACE_CHROME_STORE_URL.
- Verify installation, automatic detection/return, one-click preparation and automatic store updates in the customer's browser.
