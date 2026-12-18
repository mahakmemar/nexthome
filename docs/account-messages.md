# Account messages

Signed-in Account shows the five most recently active conversations, with the other person's name, item title, last message and time. View all opens a paginated inbox (20 conversations per page). A conversation is scoped to an ad and the buyer involved, matching the existing message model. No migration or new environment settings are needed.

Conversation pages at `/account/messages/[adId]/[buyerId]` show the full history using the existing message component, including its eight-second polling. Replies are enabled only when that exact buyer currently has the ad booked. Completed, canceled and released conversations remain readable by their original participants, with no composer. If another buyer books the item, they get their own conversation. Existing ad-page access rules remain unchanged.

`GET/POST /api/ads/[id]/messages?buyer=[buyerId]` uses participant checks and requires an existing conversation. The query selects the exact original buyer; it never falls back to the current buyer. POST rejects a closed thread with409. Without that query, the existing current-booking behavior remains. Admin status alone does not grant message access. Account messages are dynamic/private and are never cached by the service worker. Removing an ad permanently removes its messages under the existing Admin removal behavior.

Coverage: isolated database tests verify inbox sorting, pagination, latest replies, ownership and archive isolation. Browser tests cover Account navigation and replies, empty/completed/canceled history, unauthorized routes/API calls, and a new buyer's separate thread.
