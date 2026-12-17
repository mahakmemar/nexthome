CREATE TABLE "WelcomeInvite" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tokenHash" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "drafts" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" DATETIME NOT NULL,
  "revokedAt" DATETIME,
  "redeemedAt" DATETIME,
  "redemptionHash" TEXT,
  "userId" TEXT,
  CONSTRAINT "WelcomeInvite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "WelcomeInvite_tokenHash_key" ON "WelcomeInvite"("tokenHash");
CREATE INDEX "WelcomeInvite_createdAt_idx" ON "WelcomeInvite"("createdAt");
