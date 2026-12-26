CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS referral_codes (
 user_id UUID PRIMARY KEY, code TEXT NOT NULL UNIQUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (code ~ '^[A-Z0-9]{8,16}$')
);
CREATE TABLE IF NOT EXISTS referral_claims (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 referred_user_id UUID NOT NULL UNIQUE,
 referrer_user_id UUID NOT NULL,
 referral_code TEXT NOT NULL REFERENCES referral_codes(code),
 status TEXT NOT NULL DEFAULT 'awaiting_qualification'
 CHECK (status IN ('awaiting_qualification','pending_review','approved','payable','paid','rejected','reversed')),
 qualifying_deposit_event_id TEXT UNIQUE,
 qualifying_deposit_usd_cents BIGINT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 qualified_at TIMESTAMPTZ, decided_at TIMESTAMPTZ, decision_reason TEXT,
 CHECK (referrer_user_id <> referred_user_id),
 CHECK (qualifying_deposit_usd_cents IS NULL OR qualifying_deposit_usd_cents >= 1000)
);
CREATE INDEX IF NOT EXISTS referral_claims_referrer_idx ON referral_claims(referrer_user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS reward_journals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), idempotency_key TEXT NOT NULL UNIQUE,
 event_type TEXT NOT NULL, reference_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS reward_ledger_entries (
 id BIGSERIAL PRIMARY KEY, journal_id UUID NOT NULL REFERENCES reward_journals(id),
 account_code TEXT NOT NULL, debit_usd_cents BIGINT NOT NULL DEFAULT 0 CHECK (debit_usd_cents >= 0),
 credit_usd_cents BIGINT NOT NULL DEFAULT 0 CHECK (credit_usd_cents >= 0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK ((debit_usd_cents = 0) <> (credit_usd_cents = 0))
);
CREATE INDEX IF NOT EXISTS reward_ledger_journal_idx ON reward_ledger_entries(journal_id);
CREATE TABLE IF NOT EXISTS referral_audit_log (
 id BIGSERIAL PRIMARY KEY, actor_user_id UUID, referral_claim_id UUID REFERENCES referral_claims(id),
 action TEXT NOT NULL, reason TEXT, metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Runtime DB role must not receive UPDATE or DELETE on reward ledger history.
