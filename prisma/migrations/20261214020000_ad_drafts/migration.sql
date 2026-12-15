CREATE TABLE "AdDraft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "publishedAdId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AdDraft_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AdDraft_publishedAdId_key" ON "AdDraft"("publishedAdId");
CREATE INDEX "AdDraft_ownerId_publishedAdId_idx" ON "AdDraft"("ownerId", "publishedAdId");
