# Account messages

Signed-in Account shows the five most recently active conversations, with the other person's name, item title, last message and time. View all opens a paginated inbox (20 conversations per page). A conversation is scoped to an ad and the buyer involved, matching the existing message model. No migration or new environment settings are needed.

Conversation pages at `/account/messages/[adId]/[buyerId]` show the full history using the existing message component, including its eight-second polling. Conversations stay open for their original participants after completed, canceled or released pickups; both can continue reading and replying. If another buyer books the item, they get their own conversation. The completed ad page also keeps its composer. After cancellation/release, the original conversation is available from Account.

`GET/POST /api/ads/[id]/messages?buyer=[buyerId]` uses participant checks and requires an existing conversation. The query selects the exact original buyer; it never falls back to the current buyer. Booking status does not close an existing conversation. Without that query, access remains scoped to the ad’s current or completed booking. Admin status alone does not grant message access. Account messages are dynamic/private and are never cached by the service worker. Removing an ad permanently removes its messages under the existing Admin removal behavior.

Coverage: isolated database tests verify inbox sorting, pagination, latest replies, ownership and archive isolation. Browser tests cover Account navigation and replies, empty state and continued messaging after completed/canceled pickups, unauthorized routes/API calls, and a new buyer's separate thread.

New message push notifications target the exact Account conversation, including past pickups. The original buyer remains the recipient of seller replies even if somebody else subsequently books the item.
