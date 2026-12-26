# CoinNova Friends Edition

**Current release target: testnet preview only.**

CoinNova is an experimental, non-custodial wallet prototype. It is not audited and must not be used with real funds or a valuable recovery phrase.

## Testnet currently available
- Ethereum Sepolia: native test ETH balance and transfers.
- BNB Smart Chain Testnet: native tBNB balance and transfers.

Bitcoin Signet, Tron Nile, and USDT token transfers are not implemented. Do not treat test tokens as real BTC, ETH, TRX, or USDT.

## Open the testnet preview
After the GitHub Pages deployment workflow succeeds, open:
https://sadiqhakeem1984-ship-it.github.io/Coinnova/

If the page is not published yet, check repository Settings → Pages and select **GitHub Actions** as the build and deployment source, then run the **Deploy CoinNova testnet preview** workflow.

## Safe testing
1. Use a fresh test-only wallet and a new test-only recovery phrase.
2. Never paste a mainnet wallet phrase into this prototype.
3. Request faucet funds only from the official Sepolia or BNB Chain testnet faucet.
4. Verify the selected network and recipient before every test transfer.
5. Expect public testnet transactions and addresses to be visible on block explorers.

## Security and launch status
- Browser local storage is not hardware-backed secure key storage.
- The project has not received an independent security audit.
- Referral rewards are not live or payable.
- Mainnet support is disabled/not implemented and must not be enabled before threat modelling, secure key storage, chain-specific implementation, compliance review, and independent security testing.
