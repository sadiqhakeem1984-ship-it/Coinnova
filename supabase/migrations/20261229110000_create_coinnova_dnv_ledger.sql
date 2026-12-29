CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- CoinNova DNV is an internal learning ledger only. It does not represent
-- Tether USDT or create transactions on any public blockchain.
CREATE TABLE IF NOT EXISTS dummy_wallet_accounts (
  user_id TEXT PRIMARY KEY,
  wallet_id TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('master','member')),
  balance_minor NUMERIC(30,0) NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  welcome_bonus_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dummy_wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  sender_user_id TEXT REFERENCES dummy_wallet_accounts(user_id),
  receiver_user_id TEXT NOT NULL REFERENCES dummy_wallet_accounts(user_id),
  amount_minor NUMERIC(30,0) NOT NULL CHECK (amount_minor > 0),
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('welcome_bonus','member_transfer','admin_distribution')),
  network_label TEXT NOT NULL CHECK (network_label IN ('DEMO-BTC','DEMO-ERC20','DEMO-TRC20','DEMO-BEP20')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sender_user_id IS NULL OR sender_user_id <> receiver_user_id)
);

CREATE INDEX IF NOT EXISTS dummy_wallet_tx_receiver_idx
  ON dummy_wallet_transactions(receiver_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS dummy_wallet_tx_sender_idx
  ON dummy_wallet_transactions(sender_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dummy_wallet_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fixed demonstration supply: 256,000,000.00 simulated USDT.
INSERT INTO dummy_wallet_accounts(user_id,wallet_id,role,balance_minor)
VALUES ('__COINNOVA_DUMMY_MASTER__','CN-DEMO-MASTER','master',25600000000)
ON CONFLICT (user_id) DO NOTHING;

-- Keep all tables closed to the public Data API. The trusted server uses
-- a private database connection and enforces authenticated ownership.
ALTER TABLE dummy_wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dummy_wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dummy_wallet_audit_log ENABLE ROW LEVEL SECURITY;
