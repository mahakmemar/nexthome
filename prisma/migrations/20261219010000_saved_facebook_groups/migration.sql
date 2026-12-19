-- CreateTable
CREATE TABLE "FacebookGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FacebookGroup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "FacebookGroup_userId_createdAt_idx" ON "FacebookGroup"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FacebookGroup_userId_url_key" ON "FacebookGroup"("userId", "url");
