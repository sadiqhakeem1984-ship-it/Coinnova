# CoinNova multi-chain implementation plan

## Requested asset/network coverage

- BTC on Bitcoin (SegWit receive, UTXO balance, fee estimation, coin selection and signed broadcast).
- ETH on Ethereum (native balance and signed transfers).
- USDT-ERC20 on Ethereum (verified contract, token balance and signed transfer).
- TRX on Tron (native balance and signed transfers).
- USDT-TRC20 on Tron (verified TRC-20 contract, token balance and signed transfer).
- USDT-BEP20 on BNB Smart Chain (verified BEP-20 contract, token balance and signed transfer).

## Current implementation status

The current application is an EVM testnet prototype only:
- Wallet creation/import and local password-encrypted keystore.
- Ethereum Sepolia native ETH balance and transfer.
- BNB Smart Chain Testnet native tBNB balance and transfer.

BTC, Tron/TRX and USDT token balances/transfers are **not implemented**. The interface must not label these as supported until their chain-specific account derivation, balance retrieval, fee estimation and transaction signing have been tested end-to-end.

## Safe delivery sequence

1. Establish chain-specific derivation and testnet receive addresses from a recovery phrase.
2. Add read-only balances and transaction history using documented providers, with source/error visibility.
3. Add testnet-only send flows with fee preview, chain/recipient/amount confirmation, local signing and broadcast.
4. Verify the official token contract independently for each network before enabling USDT.
5. Add independent security review, threat model, secure key storage, dependency pinning, CSP, recovery testing and transaction simulation before any mainnet support.

## Security requirements

- Never transmit recovery phrases or private keys to RPCs, explorers, analytics, or a backend.
- Never infer token contracts from a ticker or token name.
- Never show a testnet token as real USDT.
- The existing localStorage keystore is not hardware-backed secure storage.
- Do not use real funds or a valuable recovery phrase in this prototype.
- Mainnet sending remains disabled until a production key-storage design and independent security review are complete.
