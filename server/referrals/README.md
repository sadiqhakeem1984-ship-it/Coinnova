# CoinNova referral backend integration scaffold

Implements the first server-side layer for the agreed rule: intended $1 reward after registration, account verification and a first confirmed deposit worth at least $10 USD.

## Included
- PostgreSQL schema for unique referral attribution, audit events and append-only ledger tables.
- Transactional functions for referral code creation, one-time attribution, qualifying-deposit recording and summary reads.
- Self-referral rejection, jurisdiction allowlist hook and pending manual-review state.

## Not a live payout system
This is an integration scaffold, not a deployed or production-ready reward service. No authentication provider, chain indexer, deposit valuation oracle, risk vendor, payout provider or funded reserve is configured. No money is credited or paid. Keep the UI status as **Coming soon — no rewards payable yet**.

## Required integration
1. Apply schema.sql through a migration role; grant the runtime role minimum privileges and no UPDATE/DELETE on ledger history.
2. Construct createReferralService({ pool, isEligibleJurisdiction }) with PostgreSQL and a real jurisdiction policy. The default denies all jurisdictions.
3. Mount API routes behind chosen authentication middleware. Derive user IDs from verified server sessions, never request JSON.
4. Allow claims only after identity-provider verification.
5. Call recordQualifyingDeposit only from a trusted internal event handler after chain transaction, finality, asset/network allowlist and USD valuation checks. Verify webhook signatures, timestamp tolerance and replay/idempotency before calling it.
6. Add a privileged audited approval workflow and regulated payout adapter only after legal, tax, privacy, sanctions and fraud reviews. Fund the reserve before rewards become payable.
7. Add reconciliation, rate limits, abuse detection, monitoring, backups and independent security review.

The service records eligibility for review only. It does not automatically approve rewards, create a withdrawable cash balance or initiate payouts. Journal posting and payout settlement require dual-control approvals and invariant tests before launch.
