-- Existing links have no fabricated visit history. Only subsequent successful guest reads record opens.
ALTER TABLE "WelcomeInvite" ADD COLUMN "firstOpenedAt" DATETIME;
ALTER TABLE "WelcomeInvite" ADD COLUMN "lastOpenedAt" DATETIME;
