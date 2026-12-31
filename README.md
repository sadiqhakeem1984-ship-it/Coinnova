# CoinNova Friends Edition

**Current release target: testnet preview only.**

CoinNova is an experimental, non-custodial wallet prototype. It is not audited and must not be used with real funds or a valuable recovery phrase.

## Testnet features currently implemented
- Ethereum Sepolia: native test ETH balance and transfer.
- BNB Smart Chain Testnet: native tBNB balance and transfer.
- Bitcoin Signet: locally derived SegWit testnet receive address, read-only balance and recent transaction history.
- Tron Nile: locally derived testnet address, read-only TRX balance and recent transaction history.
- Home, Wallet/Assets, Market, Trade, Futures and Profile navigation; market/trading screens are illustrative UI, not live execution.

## CoinNova DNV learning wallet (development; not deployed)
- The learning-mode page is `dummy-wallet.html`; it now includes Supabase email sign-up/sign-in, session refresh/sign-out, authenticated wallet and history loading, and simulated transfer requests to the backend API.
- `dummy-wallet-config.js` is a public-client configuration template. Before use, set the Supabase project URL, public anon/publishable key, and deployed API base URL. Never put `DATABASE_URL`, a Supabase service-role key, or any private credential in this browser file.
- The backend foundation defines the 256,000,000.00 DNV master supply, one-time $50 member welcome credit, member transfers, admin distributions, and audit history.
- **Live use is not enabled yet.** The Supabase migration must be applied, trusted Render environment variables and exact allowed origins configured, and two-member end-to-end transfers verified before the shared wallet can be used.
- DNV means Demo No Value. Balances and transfers are internal simulations, not Tether USDT or public blockchain transactions; they cannot be deposited, withdrawn, redeemed or exchanged.

### Live two-member DNV verification (after deployment)
Use two dedicated test-only Supabase accounts with email confirmation completed. Do not use personal accounts. Configure these values only in a trusted local shell (never commit them or paste passwords into chat):
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (public anon/publishable key)
- `COINNOVA_DNV_API_URL` (deployed Render API URL)
- `COINNOVA_E2E_MEMBER_A_EMAIL` and `COINNOVA_E2E_MEMBER_A_PASSWORD`
- `COINNOVA_E2E_MEMBER_B_EMAIL` and `COINNOVA_E2E_MEMBER_B_PASSWORD`

Run `npm run test:dnv-e2e`. The script signs in both members, loads/creates their wallets, sends exactly 0.01 simulated DNV over DNV-TRC20, and verifies the sender debit, recipient credit, and recipient history. Each run intentionally makes another 0.01 DNV test transfer. It never creates a public blockchain transaction and does not print access tokens or passwords.

## Not yet enabled
- BTC Signet and TRX Nile sending, fee estimation and transaction signing.
- USDT ERC-20, TRC-20 and BEP-20 balances/transfers. These remain disabled until test-token contracts are explicitly verified and end-to-end tests pass.
- Live market prices, XAUUSD quotes, order execution or futures trading.
- Live recovery-ticket submission: the current screen prepares a request locally for copying. No request is delivered to CoinNova support.
- Referral rewards and payouts: backend scaffolding exists, but no live identity, deposit verification or payout integration is configured.

Do not treat testnet assets as real BTC, ETH, TRX or USDT. Market artwork and sample candles are illustrative only.

## Open the testnet preview
After the GitHub Pages deployment workflow succeeds, open:
https://sadiqhakeem1984-ship-it.github.io/Coinnova/

## Safe testing
1. Use a fresh test-only wallet and a new test-only recovery phrase.
2. Never paste a mainnet wallet phrase into this prototype.
3. Request faucet funds only from official testnet faucets.
4. Verify the selected network and recipient before every test transfer.
5. Expect public testnet transactions and addresses to be visible on block explorers.

## Security and launch status
- Browser local storage is not hardware-backed secure key storage.
- The project has not received an independent security audit.
- Recovery-ticket and referral modules are backend foundations, not deployed public services.
- Mainnet support is not implemented and must not be enabled before threat modelling, secure key storage, chain-specific implementation, compliance review and independent security testing.
- Blockchain transfers are generally irreversible. A recovery request is not a reversal or refund guarantee.
