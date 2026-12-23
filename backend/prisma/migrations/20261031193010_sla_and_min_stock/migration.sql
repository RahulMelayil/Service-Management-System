-- AlterTable
ALTER TABLE "SparePart" ADD COLUMN     "minStock" INTEGER NOT NULL DEFAULT 5;

-- CreateTable
CREATE TABLE "SlaPolicy" (
    "priority" "TicketPriority" NOT NULL,
    "hours" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SlaPolicy_pkey" PRIMARY KEY ("priority")
);

INSERT INTO "SlaPolicy" ("priority", "hours", "updatedAt") VALUES
  ('URGENT', 4, now()), ('HIGH', 8, now()), ('MEDIUM', 24, now()), ('LOW', 48, now());
