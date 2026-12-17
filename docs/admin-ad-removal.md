# Removing a posted ad in Admin

Every row in Admin's Posted ads table has **Remove ad** under its title. Clicking asks “Are you sure you want to remove this ad?” twice. Canceling either prompt sends no removal request. The final prompt explains permanent removal of the ad and its booking, messages and ratings.

Removal uses an Admin-only, same-origin JSON DELETE to `/api/admin/ads/[id]`, requiring both confirmation flags and the displayed ad version/update timestamp. Changed ads return a conflict so the administrator can refresh and review again. Removal is transactional and retry-safe. Foreign-key cascades remove that ad's associated records; other ads and user accounts remain. Uploaded image files are retained because other ads can share them.

Published draft markers remain to prevent an old publishing request from recreating a removed ad. Guest welcome views filter removed public links, and the Admin guest section labels those historical prepared items **Removed ad**. If all ads in a welcome bundle are removed, its owner sees a removed notice and My ads rather than publish links or an editable draft.

Tests perform deletions only against isolated fixture databases. Production checks never delete customer ads.
