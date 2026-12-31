-- Scope idempotency keys to the authenticated actor and preserve old ledger rows.
ALTER TABLE dummy_wallet_transactions
  ADD COLUMN IF NOT EXISTS actor_user_id TEXT;

UPDATE dummy_wallet_transactions
SET actor_user_id = CASE WHEN transaction_type = 'welcome_bonus' THEN receiver_user_id ELSE COALESCE(sender_user_id, receiver_user_id) END
WHERE actor_user_id IS NULL;

ALTER TABLE dummy_wallet_transactions
  ALTER COLUMN actor_user_id SET NOT NULL;

ALTER TABLE dummy_wallet_transactions
  DROP CONSTRAINT IF EXISTS dummy_wallet_transactions_idempotency_key_key;

CREATE UNIQUE INDEX IF NOT EXISTS dummy_wallet_transactions_actor_idempotency_uidx
  ON dummy_wallet_transactions(actor_user_id, idempotency_key);
