# CoinNova Friends Edition

**Current release target: testnet preview only.**

CoinNova is an experimental, non-custodial wallet prototype. It is not audited and must not be used with real funds or a valuable recovery phrase.

## Testnet currently available
- Ethereum Sepolia: native test ETH balance and transfers.
- BNB Smart Chain Testnet: native tBNB balance and transfers.
- Bitcoin Signet: locally derived public SegWit testnet receive address only.
- Tron Nile: locally derived public testnet address only.

BTC Signet and Tron Nile balances/transfers are not enabled. USDT ERC-20, TRC-20 and BEP-20 are disabled pending verified test-token contracts and end-to-end tests. Do not treat test tokens as real BTC, ETH, TRX or USDT.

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
- Referral rewards are not live or payable.
- Mainnet support is not implemented and must not be enabled before threat modelling, secure key storage, chain-specific implementation, compliance review and independent security testing.
