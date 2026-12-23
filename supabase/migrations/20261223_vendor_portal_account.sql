-- ============================================================
-- Vendor Portal accounts
-- Additive only. Does not change existing vendor onboarding_status values.
-- ============================================================

ALTER TABLE vendors ADD COLUMN IF NOT EXISTS auth_user_id UUID;

CREATE INDEX IF NOT EXISTS idx_vendors_auth_user_id
  ON vendors (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

COMMENT ON COLUMN vendors.auth_user_id IS
  'Supabase Auth user for the vendor portal. Created automatically when the setup packet is submitted.';
