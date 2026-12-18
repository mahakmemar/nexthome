ALTER TABLE "Message" ADD COLUMN "readAt" DATETIME;
CREATE INDEX "Message_buyerId_readAt_idx" ON "Message"("buyerId", "readAt");
CREATE INDEX "Message_adId_readAt_idx" ON "Message"("adId", "readAt");
