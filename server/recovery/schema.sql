CREATE TABLE IF NOT EXISTS recovery_tickets (
  ticket_id UUID PRIMARY KEY,
  user_id TEXT NOT NULL,
  network TEXT NOT NULL CHECK (network IN ('BTC','ETH','BNB','TRON','OTHER')),
  tx_hash TEXT NOT NULL,
  mistaken_address TEXT NOT NULL,
  amount TEXT NOT NULL,
  return_address TEXT NOT NULL,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','in_review','resolved','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (network, tx_hash)
);

CREATE INDEX IF NOT EXISTS recovery_tickets_user_created_idx
  ON recovery_tickets (user_id, created_at DESC);

-- Restrict database credentials: end users must never query this table directly.
-- The API must authenticate the user, enforce rate limits, and expose only that user's
-- ticket status. Never store seed phrases, private keys, passwords, or OTPs here.
