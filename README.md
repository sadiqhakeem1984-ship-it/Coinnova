# CoinNova Friends Edition

**Current release target: testnet preview only.**

CoinNova is an experimental, non-custodial wallet prototype. It is not audited and must not be used with real funds or a valuable recovery phrase.

## Testnet features currently implemented
- Ethereum Sepolia: native test ETH balance and transfer.
- BNB Smart Chain Testnet: native tBNB balance and transfer.
- Bitcoin Signet: locally derived SegWit testnet receive address, read-only balance and recent transaction history.
- Tron Nile: locally derived testnet address, read-only TRX balance and recent transaction history.
- Home, Wallet/Assets, Market, Trade, Futures and Profile navigation; market/trading screens are illustrative UI, not live execution.

## CoinNova DNV learning wallet (new development branch)
- A separate learning-mode page is available at `dummy-wallet.html`.
- The browser-only preview starts with a simulated $50 balance and uses DNV (Demo No Value) branding and clearly identifies simulated addresses and networks.
- A PostgreSQL ledger schema and transactional service foundation define the 256,000,000.00 dummy-USDT master supply, one-time $50 welcome credit, member transfers, admin distributions, and audit history.
- The shared member ledger is **not live yet**: authenticated account endpoints, database provisioning, admin identity configuration, deployment, and cross-device integration are still required. The browser preview cannot credit another person's wallet.
- DNV balances are not Tether USDT, have no redemption value, and cannot be deposited, withdrawn, exchanged, or broadcast on a blockchain.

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
