# CoinNova multi-chain testnet milestone

## Newly implemented in this milestone
- Derive a Bitcoin Signet native SegWit (BIP-84, coin type 1) public receive address locally from the unlocked BIP-39 wallet phrase.
- Derive a Tron Nile (BIP-44, coin type 195) public address locally from the same phrase.
- Display and copy these public testnet addresses in the wallet dashboard.
- The derivation runs in the browser. The phrase and private keys are not sent to RPCs or backend services.

## Still not implemented
- BTC Signet and TRX Nile balance lookup, transaction history, fee estimation, transaction construction, signing and broadcast.
- USDT ERC-20, TRC-20 and BEP-20 balances/transfers. These remain disabled until official test-token contract addresses and decimals are independently verified for each test network.
- Mainnet support and production key storage.

## Existing functionality
- ETH Sepolia and BNB Smart Chain Testnet native balance and transfers.
- Encrypted browser keystore prototype.

## Safety
- Testnet addresses are not mainnet addresses. Never send real BTC, TRX, ETH, BNB or USDT to testnet addresses.
- The browser localStorage keystore is not hardware-backed secure storage.
- No independent security audit has been completed. Do not use a valuable recovery phrase or real funds.
- Mainnet remains out of scope until secure key storage, threat modelling, independent audit, recovery testing and transaction review are complete.
