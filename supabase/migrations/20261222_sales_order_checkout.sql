-- ============================================================
-- Additive Sales Order checkout fields for Bandit Wire LLC
-- Freight markup mode, customer total override flag, and
-- embedded Stripe PaymentIntent tracking. 100% additive /
-- idempotent: ADD COLUMN IF NOT EXISTS only.
-- ============================================================

ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS freight_markup_mode TEXT NOT NULL DEFAULT 'full_delivered';
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS customer_total_override BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;
ALTER TABLE wire_orders ADD COLUMN IF NOT EXISTS stripe_payment_method_type TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'wire_orders_freight_markup_mode_check'
  ) THEN
    ALTER TABLE wire_orders
      ADD CONSTRAINT wire_orders_freight_markup_mode_check
      CHECK (freight_markup_mode IN ('full_delivered', 'wire_only'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wire_orders_stripe_payment_intent
  ON wire_orders (stripe_payment_intent_id)
  WHERE stripe_payment_intent_id IS NOT NULL;

COMMENT ON COLUMN wire_orders.freight_markup_mode IS
  'full_delivered = 25% gross margin on wire + freight. wire_only = 25% gross margin on wire, freight passed through at cost.';
COMMENT ON COLUMN wire_orders.customer_total_override IS
  'True when an admin typed a manual customer delivered total instead of the formula result.';
COMMENT ON COLUMN wire_orders.stripe_payment_intent_id IS
  'Stripe PaymentIntent for embedded Sales Order card / ACH checkout. Service-role only.';
COMMENT ON COLUMN wire_orders.stripe_payment_method_type IS
  'card or us_bank_account after the buyer confirms payment on the Sales Order page.';
