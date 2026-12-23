-- AlterEnum
ALTER TYPE "EstimateStatus" ADD VALUE 'LOST';

-- AlterTable
ALTER TABLE "Estimate" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "lostReason" TEXT,
ADD COLUMN     "nextFollowUpAt" DATE;

-- CreateTable
CREATE TABLE "EstimateFollowUp" (
    "id" TEXT NOT NULL,
    "estimateId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "contactedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextFollowUpAt" DATE,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EstimateFollowUp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DashboardAccess" (
    "role" "UserRole" NOT NULL,
    "section" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,

    CONSTRAINT "DashboardAccess_pkey" PRIMARY KEY ("role","section")
);

-- CreateIndex
CREATE INDEX "EstimateFollowUp_estimateId_contactedAt_idx" ON "EstimateFollowUp"("estimateId", "contactedAt");

-- CreateIndex
CREATE INDEX "Estimate_status_nextFollowUpAt_idx" ON "Estimate"("status", "nextFollowUpAt");

-- AddForeignKey
ALTER TABLE "EstimateFollowUp" ADD CONSTRAINT "EstimateFollowUp_estimateId_fkey" FOREIGN KEY ("estimateId") REFERENCES "Estimate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstimateFollowUp" ADD CONSTRAINT "EstimateFollowUp_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: finished estimates get a closed date; open ones are due for a first follow-up 3 days after they were made.
UPDATE "Estimate" SET "closedAt" = "updatedAt" WHERE "status" IN ('CONVERTED', 'CANCELLED') AND "closedAt" IS NULL;
UPDATE "Estimate" SET "nextFollowUpAt" = ("estimateDate"::date + 3) WHERE "status" = 'OPEN' AND "nextFollowUpAt" IS NULL;
