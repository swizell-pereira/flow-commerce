-- Sprint 6: Payments, Invoices, Financial events

CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'REFUNDED', 'VOIDED');
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'OTHER');
CREATE TYPE "PaymentPurpose" AS ENUM ('PURCHASE', 'RENEWAL', 'MANUAL', 'REFUND');
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'PAID', 'CANCELLED', 'REFUNDED');
CREATE TYPE "FinancialEventType" AS ENUM (
  'PAYMENT_CREATED',
  'PAYMENT_SUCCEEDED',
  'PAYMENT_FAILED',
  'PAYMENT_REFUNDED',
  'PAYMENT_VOIDED',
  'INVOICE_GENERATED'
);

CREATE TABLE "Payment" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "parentPaymentId" UUID,
  "amount" DECIMAL(12,2) NOT NULL,
  "taxAmount" DECIMAL(12,2) NOT NULL,
  "totalAmount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "paymentMethod" "PaymentMethod" NOT NULL,
  "purpose" "PaymentPurpose" NOT NULL DEFAULT 'PURCHASE',
  "transactionReference" TEXT,
  "paymentGateway" TEXT,
  "gatewayReference" TEXT,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "discountReason" TEXT,
  "paidAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdBy" UUID,
  "updatedBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Invoice" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "subscriptionId" UUID NOT NULL,
  "customerId" UUID NOT NULL,
  "paymentId" UUID NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "issueDate" DATE NOT NULL,
  "dueDate" DATE NOT NULL,
  "subtotal" DECIMAL(12,2) NOT NULL,
  "taxAmount" DECIMAL(12,2) NOT NULL,
  "totalAmount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "InvoiceStatus" NOT NULL DEFAULT 'PAID',
  "createdBy" UUID,
  "updatedBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InvoiceSequence" (
  "tenantId" UUID NOT NULL,
  "lastValue" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "InvoiceSequence_pkey" PRIMARY KEY ("tenantId")
);

CREATE TABLE "FinancialEvent" (
  "id" UUID NOT NULL,
  "tenantId" UUID NOT NULL,
  "paymentId" UUID,
  "invoiceId" UUID,
  "eventType" "FinancialEventType" NOT NULL,
  "metadata" JSONB,
  "createdBy" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancialEvent_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_parentPaymentId_fkey"
  FOREIGN KEY ("parentPaymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "Invoice_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "Invoice_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "Invoice_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice"
  ADD CONSTRAINT "Invoice_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InvoiceSequence"
  ADD CONSTRAINT "InvoiceSequence_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FinancialEvent"
  ADD CONSTRAINT "FinancialEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FinancialEvent"
  ADD CONSTRAINT "FinancialEvent_paymentId_fkey"
  FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FinancialEvent"
  ADD CONSTRAINT "FinancialEvent_invoiceId_fkey"
  FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Payment_tenantId_transactionReference_key"
  ON "Payment"("tenantId", "transactionReference");
CREATE UNIQUE INDEX "Invoice_paymentId_key" ON "Invoice"("paymentId");
CREATE UNIQUE INDEX "Invoice_tenantId_invoiceNumber_key"
  ON "Invoice"("tenantId", "invoiceNumber");

CREATE INDEX "Payment_tenantId_idx" ON "Payment"("tenantId");
CREATE INDEX "Payment_customerId_idx" ON "Payment"("customerId");
CREATE INDEX "Payment_subscriptionId_idx" ON "Payment"("subscriptionId");
CREATE INDEX "Payment_status_idx" ON "Payment"("status");
CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");
CREATE INDEX "Payment_paymentMethod_idx" ON "Payment"("paymentMethod");
CREATE INDEX "Payment_tenantId_status_idx" ON "Payment"("tenantId", "status");
CREATE INDEX "Payment_tenantId_customerId_idx" ON "Payment"("tenantId", "customerId");
CREATE INDEX "Payment_tenantId_paidAt_idx" ON "Payment"("tenantId", "paidAt");
CREATE INDEX "Payment_parentPaymentId_idx" ON "Payment"("parentPaymentId");

CREATE INDEX "Invoice_tenantId_idx" ON "Invoice"("tenantId");
CREATE INDEX "Invoice_customerId_idx" ON "Invoice"("customerId");
CREATE INDEX "Invoice_subscriptionId_idx" ON "Invoice"("subscriptionId");
CREATE INDEX "Invoice_status_idx" ON "Invoice"("status");
CREATE INDEX "Invoice_issueDate_idx" ON "Invoice"("issueDate");
CREATE INDEX "Invoice_tenantId_status_idx" ON "Invoice"("tenantId", "status");
CREATE INDEX "Invoice_tenantId_issueDate_idx" ON "Invoice"("tenantId", "issueDate");

CREATE INDEX "FinancialEvent_tenantId_idx" ON "FinancialEvent"("tenantId");
CREATE INDEX "FinancialEvent_paymentId_idx" ON "FinancialEvent"("paymentId");
CREATE INDEX "FinancialEvent_invoiceId_idx" ON "FinancialEvent"("invoiceId");
CREATE INDEX "FinancialEvent_eventType_idx" ON "FinancialEvent"("eventType");
CREATE INDEX "FinancialEvent_createdAt_idx" ON "FinancialEvent"("createdAt");
CREATE INDEX "FinancialEvent_tenantId_paymentId_idx" ON "FinancialEvent"("tenantId", "paymentId");
