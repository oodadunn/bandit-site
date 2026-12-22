-- ============================================================
-- Unified Bandit Wire Admin authentication challenges
-- Magic links and 6-digit email codes. Service-role only.
-- ============================================================

CREATE TABLE IF NOT EXISTS admin_auth_challenges (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL,
  purpose         TEXT NOT NULL CHECK (purpose IN ('magic_link', 'password_2fa')),
  token_hash      TEXT,
  code_hash       TEXT NOT NULL,
  expires_at      TIMESTAMPTZ NOT NULL,
  consumed_at     TIMESTAMPTZ,
  attempt_count   INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_auth_challenges_email_created
  ON admin_auth_challenges (email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_auth_challenges_expires
  ON admin_auth_challenges (expires_at);

ALTER TABLE admin_auth_challenges ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE admin_auth_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE admin_auth_challenges TO service_role;

COMMENT ON TABLE admin_auth_challenges IS
  'Single-use admin magic-link and email 2FA challenges. Service-role only.';
