-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "merchantName" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "entrySource" TEXT NOT NULL DEFAULT 'MANUAL';

-- Backfill entrySource for transactions created via UPI PaymentAttempt
UPDATE "Transaction"
SET "entrySource" = 'UPI'
WHERE EXISTS (
  SELECT 1 FROM "PaymentAttempt" pa WHERE pa."transactionId" = "Transaction"."id"
);

-- Backfill merchantName from linked Merchant records
UPDATE "Transaction"
SET "merchantName" = (
  SELECT m."name" FROM "Merchant" m WHERE m."id" = "Transaction"."merchantId"
)
WHERE "merchantId" IS NOT NULL AND "merchantName" IS NULL;

-- CreateIndex
CREATE INDEX "Transaction_userId_entrySource_idx" ON "Transaction"("userId", "entrySource");
