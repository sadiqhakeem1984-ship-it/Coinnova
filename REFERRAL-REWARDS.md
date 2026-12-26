# CoinNova $1 referral reward — implementation specification

## User-facing promise
The intended reward is **USD $1 for each eligible, unique referral**. This is a product requirement only; it is not currently active and no payout is currently possible.

## Eligibility policy (proposed default; must be approved before launch)
- A referral must be a genuinely new user with a verified account.
- The referral must be attributed to exactly one valid referral code.
- Self-referrals, duplicate identities, automated/bot registrations, sanctioned or otherwise ineligible users, and abuse patterns are excluded.
- One reward maximum per referred user; retries and repeated webhook deliveries must never create duplicate rewards.
- The referred user's qualifying action is completion of registration, account verification, and their first confirmed deposit of at least **USD $10 (or the clearly disclosed equivalent in an accepted deposit asset)**. The accepted assets/networks, any waiting/hold period, and eligible jurisdictions must be clearly disclosed before the inviter shares the code. A deposit alone never guarantees approval if fraud/compliance checks fail.
- Do not require a crypto deposit merely to unlock a marketing reward unless the business/legal review explicitly approves and clearly discloses that condition.

## Ledger and payout design
- Implement rewards on a trusted server, never in browser localStorage or client-side JavaScript.
- Use an append-only, double-entry ledger with immutable event IDs, idempotency keys, timestamps, currency, status, and audit trail.
- Reward lifecycle: pending -> approved -> payable -> paid, with rejected/reversed states and reason codes.
- Reserve sufficient USD-denominated reward funds before promising a payable reward. Never mint or imply a guaranteed dollar balance without funded backing.
- Payout only through a regulated, reviewed payment provider and after required identity, fraud, tax, sanctions, and jurisdiction checks.
- Keep wallet private keys and recovery phrases completely separate from referral accounts and payout services.
- Provide user-visible terms, eligibility, reward status, payout method, fees, limits, expiry and dispute/contact process.

## Required server-side controls
- Authentication and verified account identity.
- Referral code generation and attribution with uniqueness constraints.
- Fraud/risk checks, rate limits, device/account relationship signals, and manual review queue.
- Signed provider webhooks, replay protection, idempotent processing and reconciliation.
- Admin controls with least privilege, dual approval for manual adjustments, and complete audit logs.
- Privacy retention policy and deletion/export workflows.

## API outline (not implemented)
- POST /api/referrals/code — create or retrieve the authenticated user's code.
- POST /api/referrals/claim — attribute a new account to a code once.
- GET /api/referrals/summary — return counts and reward states from the server ledger.
- POST /api/internal/referrals/events — authenticated provider event ingestion; never public.
- POST /api/admin/referrals/{id}/decision — privileged review with audit record.

## Launch gates
1. Eligibility trigger selected: new user completes registration, account verification, and first confirmed deposit of at least USD $10 (or disclosed equivalent). Still confirm accepted assets/networks, hold period, eligible countries and payout method.
2. Select and configure a backend, database, authentication and regulated payout provider.
3. Complete legal, tax, privacy and fraud review for each launch jurisdiction.
4. Implement and test ledger, webhook security, reconciliation and abuse controls.
5. Independently review the implementation and fund the reward reserve.
6. Only then remove the "not active" label and advertise the $1 reward.

## Current status
**Not implemented; no referral tracking, ledger, backend, or payout exists.** Any UI preview must say "Coming soon — no rewards payable yet." Do not represent a local counter or client-side value as cash or a withdrawable balance.
