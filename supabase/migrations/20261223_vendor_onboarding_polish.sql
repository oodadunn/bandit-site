-- ============================================================
-- Vendor onboarding polish
-- Additive only. Does not rewrite existing onboarding_status values.
-- Bank routing and account numbers still never land in this store.
-- ============================================================

ALTER TABLE vendors ADD COLUMN IF NOT EXISTS remit_mailing_address TEXT;

ALTER TABLE vendors ALTER COLUMN remittance_method SET DEFAULT 'ACH';
ALTER TABLE vendors ALTER COLUMN payment_terms SET DEFAULT 'Net 45';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vendors_remittance_method_check'
      AND conrelid = 'public.vendors'::regclass
  ) THEN
    ALTER TABLE vendors DROP CONSTRAINT vendors_remittance_method_check;
  END IF;

  ALTER TABLE vendors
    ADD CONSTRAINT vendors_remittance_method_check
    CHECK (remittance_method IN ('ACH', 'Check', 'ACH via Mercury'));
END $$;

COMMENT ON COLUMN vendors.remit_mailing_address IS
  'Mailing address used when the vendor prefers Check remittance.';
COMMENT ON COLUMN vendors.remittance_method IS
  'ACH or Check. Legacy ACH via Mercury remains accepted.';
COMMENT ON COLUMN vendors.remit_email IS
  'Accounts receivable email for banking-partner payment links and remittance notices.';
