-- AddUser.referralCode (unique, nullable)
ALTER TABLE "User" ADD COLUMN "referralCode" TEXT;
CREATE UNIQUE INDEX "User_referralCode_key" ON "User"("referralCode");

-- AddRiderProfile.referredBy (nullable)
ALTER TABLE "RiderProfile" ADD COLUMN "referredBy" TEXT;
