CREATE TABLE "EmailSignInLink" (
    "email" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "browserHash" TEXT NOT NULL,
    "next" TEXT NOT NULL,
    "pickupToken" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME
);
CREATE UNIQUE INDEX "EmailSignInLink_tokenHash_key" ON "EmailSignInLink"("tokenHash");
CREATE INDEX "EmailSignInLink_expiresAt_idx" ON "EmailSignInLink"("expiresAt");
