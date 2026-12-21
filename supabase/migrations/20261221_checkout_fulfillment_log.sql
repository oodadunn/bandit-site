-- ============================================================
-- Stripe Checkout fulfillment idempotency ledger
-- Private table. Service-role only. Zero public read policies.
-- Prevents duplicate customer/fulfillment emails, Attio notes, and
-- BW-PO drafts when Stripe retries checkout webhooks, including ACH.
-- ============================================================

CREATE TABLE IF NOT EXISTS checkout_fulfillment_log (
  stripe_session_id TEXT NOT NULL,
  step              TEXT NOT NULL
                      CHECK (step IN (
                        'pending_payment_recorded',
                        'customer_confirmation_email',
                        'fulfillment_notification_email',
                        'attio_order_sync',
                        'purchase_order_draft',
                        'async_payment_failed_notice'
                      )),
  status            TEXT NOT NULL DEFAULT 'started'
                      CHECK (status IN ('started', 'completed', 'failed')),
  payment_status    TEXT,
  event_type        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (stripe_session_id, step)
);

CREATE INDEX IF NOT EXISTS idx_checkout_fulfillment_log_status
  ON checkout_fulfillment_log (status, updated_at DESC);

ALTER TABLE checkout_fulfillment_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE checkout_fulfillment_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE checkout_fulfillment_log TO service_role;

COMMENT ON TABLE checkout_fulfillment_log IS
  'Private Stripe Checkout fulfillment ledger. Service-role only. Never expose on public surfaces.';
