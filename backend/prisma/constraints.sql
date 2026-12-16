-- Versioned SQL CHECK constraints to include in the initial Prisma migration
-- (and preserve across all future schema migrations).

-- 1. Enforce platform-level SUPER_ADMIN vs. tenant-scoped User invariant
ALTER TABLE "User"
ADD CONSTRAINT "chk_user_super_admin_tenant"
CHECK (
  ("role" = 'SUPER_ADMIN' AND "tenantId" IS NULL)
  OR
  ("role" <> 'SUPER_ADMIN' AND "tenantId" IS NOT NULL)
);

-- 2. Enforce financial ledger and fee invariants
ALTER TABLE "FeeRecord"
ADD CONSTRAINT "chk_fee_record_non_negative"
CHECK (
  "amountDue" >= 0
  AND "discountAmount" >= 0
  AND "amountPaid" >= 0
);

ALTER TABLE "FeePayment"
ADD CONSTRAINT "chk_fee_payment_positive_amount"
CHECK ("amount" > 0);

ALTER TABLE "FeePayment"
ADD CONSTRAINT "chk_fee_payment_entry_direction"
CHECK (
  ("entryType" = 'PAYMENT' AND "direction" = 'CREDIT' AND "reversedPaymentId" IS NULL)
  OR
  ("entryType" = 'REVERSAL' AND "direction" = 'DEBIT' AND "reversedPaymentId" IS NOT NULL)
  OR
  ("entryType" = 'ADJUSTMENT')
);

-- 3. Enforce examination and marks invariants
ALTER TABLE "Examination"
ADD CONSTRAINT "chk_examination_marks_bounds"
CHECK (
  "totalMarks" > 0
  AND "passMarks" >= 0
  AND "passMarks" <= "totalMarks"
);

ALTER TABLE "ExamResult"
ADD CONSTRAINT "chk_exam_result_non_negative"
CHECK (
  "marksObtained" >= 0
  AND "percentage" >= 0
  AND "percentage" <= 100
);

ALTER TABLE "Examination"
ADD CONSTRAINT "chk_examination_duration_positive"
CHECK (
  "durationMinutes" IS NULL
  OR "durationMinutes" > 0
);
