-- Additional sharing credentials preserve older, one-way-hashed invitation links.
ALTER TABLE "WelcomeInvite" ADD COLUMN "shareTokenHash" TEXT;
ALTER TABLE "WelcomeInvite" ADD COLUMN "shareTokenEncrypted" TEXT;
CREATE UNIQUE INDEX "WelcomeInvite_shareTokenHash_key" ON "WelcomeInvite"("shareTokenHash");
