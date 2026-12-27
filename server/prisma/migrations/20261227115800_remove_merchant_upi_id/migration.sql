-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Merchant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "categoryHint" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Merchant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Merchant" ("categoryHint", "createdAt", "id", "name", "notes", "phone", "updatedAt", "userId") SELECT "categoryHint", "createdAt", "id", "name", "notes", "phone", "updatedAt", "userId" FROM "Merchant";
DROP TABLE "Merchant";
ALTER TABLE "new_Merchant" RENAME TO "Merchant";
CREATE INDEX "Merchant_userId_name_idx" ON "Merchant"("userId", "name");
CREATE TABLE "new_PaymentAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "transactionId" TEXT,
    "merchantId" TEXT,
    "merchantName" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "trRef" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "description" TEXT NOT NULL,
    "note" TEXT,
    "upiApp" TEXT NOT NULL DEFAULT 'OTHER',
    "upiUri" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "utrNumber" TEXT,
    "utrSubmittedAt" DATETIME,
    "verificationSource" TEXT NOT NULL DEFAULT 'NONE',
    "gatewayOrderId" TEXT,
    "gatewayPaymentId" TEXT,
    "verifiedAt" DATETIME,
    "failureReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PaymentAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PaymentAttempt_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PaymentAttempt_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PaymentAttempt" ("amountPaise", "createdAt", "currency", "description", "failureReason", "gatewayOrderId", "gatewayPaymentId", "id", "idempotencyKey", "merchantId", "merchantName", "note", "status", "trRef", "transactionId", "updatedAt", "upiApp", "upiUri", "userId", "utrNumber", "utrSubmittedAt", "verificationSource", "verifiedAt") SELECT "amountPaise", "createdAt", "currency", "description", "failureReason", "gatewayOrderId", "gatewayPaymentId", "id", "idempotencyKey", "merchantId", "merchantName", "note", "status", "trRef", "transactionId", "updatedAt", "upiApp", "upiUri", "userId", "utrNumber", "utrSubmittedAt", "verificationSource", "verifiedAt" FROM "PaymentAttempt";
DROP TABLE "PaymentAttempt";
ALTER TABLE "new_PaymentAttempt" RENAME TO "PaymentAttempt";
CREATE UNIQUE INDEX "PaymentAttempt_trRef_key" ON "PaymentAttempt"("trRef");
CREATE INDEX "PaymentAttempt_userId_status_idx" ON "PaymentAttempt"("userId", "status");
CREATE INDEX "PaymentAttempt_transactionId_idx" ON "PaymentAttempt"("transactionId");
CREATE UNIQUE INDEX "PaymentAttempt_userId_idempotencyKey_key" ON "PaymentAttempt"("userId", "idempotencyKey");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
