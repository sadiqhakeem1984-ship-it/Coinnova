# CoinNova Friends Edition — Wallet prototype

## Implemented
- Browser-based, non-custodial EVM testnet prototype.
- Create wallet and show a 12-word recovery phrase during setup.
- Import a valid recovery phrase.
- Encrypt wallet JSON locally with a password using ethers.js keystore encryption.
- Store only encrypted JSON in browser localStorage; password is not persisted.
- Unlock and lock wallet.
- Display public address and native balance on Ethereum Sepolia and BNB Smart Chain Testnet.
- Send native testnet coin after explicit confirmation.

## Limitations
- Prototype only; not independently audited.
- Bitcoin Signet, Tron Nile, USDT token transfers, transaction history indexing, biometric unlock, hardware-backed key storage and mainnet support are not implemented.
- Browser localStorage is not hardware-backed secure storage. An attacker controlling the unlocked browser session or browser profile may compromise the wallet.
- ethers.js is loaded from a pinned CDN URL. Production should vendor and integrity-pin dependencies.
- Do not use real funds or a recovery phrase protecting valuable assets.

## Before production
Independent security review, threat model, hardware-backed key storage, verified token contracts, transaction simulation and fee estimation, chain/address confirmation, dependency pinning, CSP, reproducible builds, secure updates, and recovery testing are required.
