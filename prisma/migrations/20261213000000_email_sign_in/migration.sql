CREATE TABLE "EmailSignIn" (
    "email" TEXT NOT NULL PRIMARY KEY,
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "browserHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME
);

CREATE UNIQUE INDEX "EmailSignIn_id_key" ON "EmailSignIn"("id");
CREATE INDEX "EmailSignIn_expiresAt_idx" ON "EmailSignIn"("expiresAt");
