-- ============================================================
-- Vendor self-serve onboarding + approval gate
-- Additive only. Service-role tables stay private.
-- Never store bank routing or account numbers here.
-- Mercury Bill Pay remains the system of record for ACH details.
-- ============================================================

ALTER TABLE vendors ADD COLUMN IF NOT EXISTS dba_name TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS remit_email TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS remittance_method TEXT NOT NULL DEFAULT 'ACH via Mercury';
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS lead_time_days INTEGER;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS warehouse_zips TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS product_lines TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS onboarding_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS w9_received_at TIMESTAMPTZ;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS w9_storage_path TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS mercury_remittance_verified_at TIMESTAMPTZ;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS onboarding_submitted_at TIMESTAMPTZ;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS onboarding_token TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS onboarding_reminder_sent_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vendors_onboarding_status_check'
      AND conrelid = 'public.vendors'::regclass
  ) THEN
    ALTER TABLE vendors
      ADD CONSTRAINT vendors_onboarding_status_check
      CHECK (onboarding_status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vendors_remittance_method_check'
      AND conrelid = 'public.vendors'::regclass
  ) THEN
    ALTER TABLE vendors
      ADD CONSTRAINT vendors_remittance_method_check
      CHECK (remittance_method IN ('ACH via Mercury', 'Check'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_vendors_onboarding_token
  ON vendors (onboarding_token)
  WHERE onboarding_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_vendors_onboarding_status
  ON vendors (onboarding_status, created_at DESC);

-- Existing directory vendors were already used for purchasing.
-- Keep them approved so live POs are not blocked after this migration.
UPDATE vendors
SET
  onboarding_status = 'approved',
  w9_received_at = COALESCE(w9_received_at, now()),
  mercury_remittance_verified_at = COALESCE(mercury_remittance_verified_at, now()),
  approved_at = COALESCE(approved_at, now()),
  updated_at = now()
WHERE onboarding_submitted_at IS NULL
  AND onboarding_status = 'pending';

COMMENT ON COLUMN vendors.onboarding_status IS
  'pending until W-9 and Mercury remittance are verified; approved vendors may receive emailed POs.';
COMMENT ON COLUMN vendors.w9_storage_path IS
  'Private storage path in vendor-documents. Never a public URL.';
COMMENT ON COLUMN vendors.remit_email IS
  'Accounts receivable email for Mercury payment links and remittance notices.';

-- Private W-9 bucket. No public policies; the Next.js server uses the service role.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'vendor-documents',
      'vendor-documents',
      false,
      10485760,
      ARRAY['application/pdf']
    )
    ON CONFLICT (id) DO UPDATE
      SET public = false,
          file_size_limit = 10485760,
          allowed_mime_types = ARRAY['application/pdf'];
  END IF;
END $$;
