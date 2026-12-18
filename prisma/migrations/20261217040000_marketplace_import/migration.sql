ALTER TABLE "WelcomeInvite" ADD COLUMN "sourceProfileId" TEXT;
ALTER TABLE "WelcomeInvite" ADD COLUMN "sourceListingIds" TEXT NOT NULL DEFAULT '[]';
CREATE UNIQUE INDEX "WelcomeInvite_sourceProfileId_key" ON "WelcomeInvite"("sourceProfileId");
