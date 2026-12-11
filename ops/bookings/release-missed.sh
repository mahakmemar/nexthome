#!/usr/bin/env bash
set -euo pipefail
# Read the secret inside the app container so it never appears in command arguments.
docker exec nexthome-app-1 node -e '
const secret = process.env.CRON_SECRET;
if (!secret) { console.error("Booking expiry secret is not configured"); process.exit(1); }
fetch("http://127.0.0.1:3000/api/jobs/release-missed", {
  method: "POST", headers: { "x-cron-secret": secret }, signal: AbortSignal.timeout(45000)
}).then(async response => {
  if (!response.ok) throw new Error("Booking expiry job HTTP " + response.status);
  const result = await response.json(); console.log("Expired bookings released: " + result.released.length);
}).catch(error => { console.error(error.message); process.exitCode = 1; });
'
