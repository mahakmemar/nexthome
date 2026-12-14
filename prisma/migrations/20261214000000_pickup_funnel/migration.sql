CREATE TABLE "PickupJourney" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adId" TEXT NOT NULL,
    "visitorKey" TEXT NOT NULL,
    "journeyKey" TEXT NOT NULL,
    "userId" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pickupClickedAt" DATETIME,
    "signInOpenedAt" DATETIME,
    "emailSubmittedAt" DATETIME,
    "oauthStartedAt" DATETIME,
    "oauthProvider" TEXT,
    "signedInAt" DATETIME,
    "signInMethod" TEXT,
    "bookedAt" DATETIME,
    "emailLeftAt" DATETIME,
    CONSTRAINT "PickupJourney_adId_fkey" FOREIGN KEY ("adId") REFERENCES "Ad" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PickupJourney_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PickupJourney_adId_journeyKey_key" ON "PickupJourney"("adId", "journeyKey");
CREATE INDEX "PickupJourney_startedAt_idx" ON "PickupJourney"("startedAt");
CREATE INDEX "PickupJourney_userId_idx" ON "PickupJourney"("userId");
