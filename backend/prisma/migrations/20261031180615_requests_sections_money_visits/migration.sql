-- CreateEnum
CREATE TYPE "WarrantyStatus" AS ENUM ('IN_WARRANTY', 'OUT_OF_WARRANTY');

-- CreateEnum
CREATE TYPE "RepairStatus" AS ENUM ('SENT', 'IN_REPAIR', 'REPAIRED', 'REPLACED', 'REJECTED', 'RECEIVED_BACK');

-- CreateEnum
CREATE TYPE "HandoverStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "MoneyType" AS ENUM ('GST', 'JOB');

-- CreateEnum
CREATE TYPE "MoneyStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CLOSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ServiceType" ADD VALUE 'SALE';
ALTER TYPE "ServiceType" ADD VALUE 'OTHER';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "referredBy" TEXT;

-- AlterTable
ALTER TABLE "Estimate" ADD COLUMN     "sectionId" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "sectionId" TEXT;

-- AlterTable
ALTER TABLE "ServiceRequest" ADD COLUMN     "accessories" TEXT,
ADD COLUMN     "closeBillAmount" DECIMAL(12,2),
ADD COLUMN     "closeBillNo" TEXT,
ADD COLUMN     "closeCost" DECIMAL(12,2),
ADD COLUMN     "closePaymentCollected" BOOLEAN,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "itemCondition" TEXT,
ADD COLUMN     "itemDescription" TEXT,
ADD COLUMN     "itemReceived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "receivedAt" TIMESTAMP(3),
ADD COLUMN     "sectionId" TEXT,
ADD COLUMN     "serialNo" TEXT;

-- CreateTable
CREATE TABLE "CustomerSection" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceCentre" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactPerson" TEXT,
    "mobile" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "authorisedFor" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceCentre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExternalRepair" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "serviceCentreId" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "serialNo" TEXT,
    "warrantyStatus" "WarrantyStatus" NOT NULL,
    "warrantyNote" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedBackAt" DATE,
    "centreRefNo" TEXT,
    "status" "RepairStatus" NOT NULL DEFAULT 'SENT',
    "receivedBackAt" TIMESTAMP(3),
    "replacementSerialNo" TEXT,
    "centreCost" DECIMAL(12,2),
    "chargeToCustomer" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExternalRepair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HandoverRequest" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "suggestedToId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "HandoverStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "newEngineerId" TEXT,
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HandoverRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EngineerCollection" (
    "id" TEXT NOT NULL,
    "voucherNo" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "ticketId" TEXT,
    "customerId" TEXT,
    "description" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentMode" "PaymentMode" NOT NULL,
    "amountType" "MoneyType" NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "MoneyStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EngineerCollection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reimbursement" (
    "id" TEXT NOT NULL,
    "voucherNo" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "ticketId" TEXT,
    "description" TEXT NOT NULL,
    "particular" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentMode" "PaymentMode" NOT NULL,
    "amountType" "MoneyType" NOT NULL,
    "narration" TEXT,
    "spentAt" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "MoneyStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reimbursement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingVisit" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "customerId" TEXT,
    "prospectName" TEXT,
    "contactPerson" TEXT,
    "contactMobile" TEXT,
    "purpose" TEXT NOT NULL,
    "place" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startLat" DOUBLE PRECISION,
    "startLng" DOUBLE PRECISION,
    "endedAt" TIMESTAMP(3),
    "endLat" DOUBLE PRECISION,
    "endLng" DOUBLE PRECISION,
    "outcome" TEXT,
    "nextAction" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingVisit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomerSection_customerId_name_key" ON "CustomerSection"("customerId", "name");

-- CreateIndex
CREATE INDEX "ExternalRepair_status_sentAt_idx" ON "ExternalRepair"("status", "sentAt");

-- CreateIndex
CREATE INDEX "ExternalRepair_ticketId_idx" ON "ExternalRepair"("ticketId");

-- CreateIndex
CREATE INDEX "HandoverRequest_status_createdAt_idx" ON "HandoverRequest"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EngineerCollection_voucherNo_key" ON "EngineerCollection"("voucherNo");

-- CreateIndex
CREATE INDEX "EngineerCollection_staffId_collectedAt_idx" ON "EngineerCollection"("staffId", "collectedAt");

-- CreateIndex
CREATE INDEX "EngineerCollection_status_idx" ON "EngineerCollection"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Reimbursement_voucherNo_key" ON "Reimbursement"("voucherNo");

-- CreateIndex
CREATE INDEX "Reimbursement_staffId_spentAt_idx" ON "Reimbursement"("staffId", "spentAt");

-- CreateIndex
CREATE INDEX "Reimbursement_status_idx" ON "Reimbursement"("status");

-- CreateIndex
CREATE INDEX "MarketingVisit_staffId_startedAt_idx" ON "MarketingVisit"("staffId", "startedAt");

-- CreateIndex
CREATE INDEX "MarketingVisit_endedAt_idx" ON "MarketingVisit"("endedAt");

-- AddForeignKey
ALTER TABLE "ServiceRequest" ADD CONSTRAINT "ServiceRequest_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "CustomerSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceRequest" ADD CONSTRAINT "ServiceRequest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "CustomerSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Estimate" ADD CONSTRAINT "Estimate_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "CustomerSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerSection" ADD CONSTRAINT "CustomerSection_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalRepair" ADD CONSTRAINT "ExternalRepair_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ServiceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalRepair" ADD CONSTRAINT "ExternalRepair_serviceCentreId_fkey" FOREIGN KEY ("serviceCentreId") REFERENCES "ServiceCentre"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExternalRepair" ADD CONSTRAINT "ExternalRepair_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverRequest" ADD CONSTRAINT "HandoverRequest_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ServiceRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverRequest" ADD CONSTRAINT "HandoverRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverRequest" ADD CONSTRAINT "HandoverRequest_suggestedToId_fkey" FOREIGN KEY ("suggestedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverRequest" ADD CONSTRAINT "HandoverRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverRequest" ADD CONSTRAINT "HandoverRequest_newEngineerId_fkey" FOREIGN KEY ("newEngineerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineerCollection" ADD CONSTRAINT "EngineerCollection_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineerCollection" ADD CONSTRAINT "EngineerCollection_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineerCollection" ADD CONSTRAINT "EngineerCollection_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ServiceRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EngineerCollection" ADD CONSTRAINT "EngineerCollection_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reimbursement" ADD CONSTRAINT "Reimbursement_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reimbursement" ADD CONSTRAINT "Reimbursement_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reimbursement" ADD CONSTRAINT "Reimbursement_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "ServiceRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingVisit" ADD CONSTRAINT "MarketingVisit_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingVisit" ADD CONSTRAINT "MarketingVisit_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: the creator of an existing request is whoever made its first status entry.
UPDATE "ServiceRequest" t
SET "createdById" = (
  SELECT h."changedById" FROM "TicketStatusHistory" h WHERE h."ticketId" = t.id ORDER BY h."createdAt" ASC LIMIT 1
)
WHERE t."createdById" IS NULL;
