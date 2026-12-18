# Proposed Chrome Web Store privacy answers — publisher review required

Single purpose: help a signed-in SwapCommunity seller transfer the selected public item listing to Facebook's new item form, with user review and publication.

Permissions:
- storage: temporary per-tab prepared listing jobs in storage.session; no persistent browsing history.
- scripting: inject the included bridge into already-open SwapCommunity tabs after install/update so the seller's page detects the new helper without refresh. This is limited by production-only host permission. Installation from an ad may focus that existing tab; no data-entry/publishing action is initiated on install.
- https://theswapcommunity.com/*: get the selected owner's listing and public item photos, and activate the app bridge.
- Facebook /marketplace/create/item*: content script only, reads the relevant item-form values to avoid replacing existing text and fills fields after a user action.

Remote code: none. Included scripts only. Server responses are JSON item data and image files, never executable code.

Data handling to disclose: user-provided listing content / website content (title, description, price, public area, photos and URLs). This is handled even though temporary storage and processing are local. Transfer to Facebook is the explicit core action selected by the user. The helper uses the existing website sign-in via normal same-origin browser requests but does not read or store cookie/password/token contents. It does not request contacts/messages/history.

Do not claim no data handling. Do not claim the publisher receives no app requests: the app authenticates the seller and serves the listing and photos. No separate extension telemetry server, sale of data, advertising use, or unrelated transfer is implemented.

Retention: prepared job access expires after15 minutes, records are removed on tab close/browser exit, expired records are also cleaned on later helper activity. Pending installation marker is an ad ID/timestamp in that app tab's sessionStorage, cleared when helper is detected and ignored after10 minutes. Uninstall removes extension session storage. App account data follows the main site privacy policy.

Publisher must confirm: identity/contact, privacy URL, declarations in the actual dashboard, supported distribution countries and reviewer access. This file is a factual draft, not a legal certification or an assertion of approval.
