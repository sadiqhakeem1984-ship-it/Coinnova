# CoinNova multi-chain implementation plan

## Target assets and networks

| Asset | Network | Wallet support required |
|---|---|---|
| BTC | Bitcoin | BIP-39/BIP-44 key derivation, SegWit receive address, UTXO balance, fee estimate, UTXO selection, signed transaction broadcast |
| ETH | Ethereum | EVM address, native balance, gas estimate, chain ID verification, signed transfer |
| USDT-ERC20 | Ethereum | Verified token contract, decimals, token balance, allowance-free transfer, gas estimate |
| TRX | Tron | TRON address derivation, TRX balance, bandwidth/energy estimate, signed transfer |
| USDT-TRC20 | Tron | Verified TRC-20 contract, decimals, token balance, energy/bandwidth estimate, signed transfer |
| USDT-BEP20 | BNB Smart Chain | Verified BEP-20 contract, token balance, gas estimate, chain ID verification |

## Development stages

1. **Testnet foundations**: derive chain-specific accounts from one recovery phrase; display BTC Signet, ETH Sepolia, BNB testnet and Tron Nile addresses; use testnet-only RPC/explorer services.
2. **Read-only assets**: balances and transaction history from documented providers; show provider/source and errors clearly.
3. **Testnet transactions**: fee preview, chain/address confirmation, explicit review screen, local signing and broadcast. Never transmit seed phrases or private keys to a backend.
4. **Token support**: only enable USDT on networks after verifying the official token contract for that specific network. Testnet tokens must be labelled as test tokens, never presented as real USDT.
5. **Security and production**: independent audit, threat model, dependency pinning, CSP, secure key storage, recovery tests, transaction simulation, supply-chain review and operational monitoring before any mainnet funds are supported.

## Safety constraints

- The existing browser localStorage keystore is a prototype and is not hardware-backed secure storage.
- Do not use real funds or a valuable seed phrase in the current prototype.
- Never hardcode an unverified token contract or infer a token contract from its ticker/name.
- Never send a recovery phrase/private key to an RPC, explorer, analytics service or server.
- Mainnet sending stays disabled until security review and production key-storage design are complete.
- A displayed address or balance is not proof that a transaction is safe; users must verify network, asset, recipient, amount and fee before signing.

## Current status

The first prototype currently supports only native ETH on Sepolia and native tBNB on BNB Smart Chain Testnet. BTC, Tron/TRX and all USDT token flows are not implemented yet. This document is a delivery plan, not a claim that those features are complete.
