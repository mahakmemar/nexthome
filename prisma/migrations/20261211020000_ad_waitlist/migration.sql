CREATE TABLE "AdWaitlist" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "adId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "availableAt" DATETIME,
  "pushSentAt" DATETIME,
  CONSTRAINT "AdWaitlist_adId_fkey" FOREIGN KEY ("adId") REFERENCES "Ad"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AdWaitlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AdWaitlist_adId_userId_key" ON "AdWaitlist"("adId", "userId");
CREATE INDEX "AdWaitlist_userId_availableAt_idx" ON "AdWaitlist"("userId", "availableAt");
