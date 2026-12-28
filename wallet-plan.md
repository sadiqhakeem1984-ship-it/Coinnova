# CoinNova multi-chain implementation plan

## Requested asset/network coverage

- BTC on Bitcoin (SegWit receive, UTXO balance, fee estimation, coin selection and signed broadcast).
- ETH on Ethereum (native balance and signed transfers).
- USDT-ERC20 on Ethereum (verified contract, token balance and signed transfer).
- TRX on Tron (native balance and signed transfers).
- USDT-TRC20 on Tron (verified TRC-20 contract, token balance and signed transfer).
- USDT-BEP20 on BNB Smart Chain (verified BEP-20 contract, token balance and signed transfer).

## Current implementation status

The current application is a testnet prototype:
- Wallet creation/import and local password-encrypted EVM keystore.
- Ethereum Sepolia native test ETH balance and transfer.
- BNB Smart Chain Testnet native tBNB balance and transfer.
- Bitcoin Signet receive address derivation, read-only balance and recent transaction history.
- Tron Nile receive address derivation, read-only TRX balance and recent transaction history.

Still not implemented:
- BTC Signet and TRX Nile transaction signing, fee estimation and sending.
- USDT token balances and transfers on any network.
- Live market data or real trading/order execution.
- Deployed recovery-ticket API and live support inbox.
- Live referral identity/deposit verification or reward payouts.

The interface and documentation must clearly distinguish read-only support from sending capability. A displayed receive address or balance does not mean that a network supports outgoing transactions.

## Safe delivery sequence

1. Complete and test BTC Signet and Tron Nile testnet-only send flows, including fee preview, transaction simulation/validation, local signing, broadcast and explorer verification.
2. Verify token contract addresses from authoritative network sources before implementing test-token balance and transfer support. Never assume a token is genuine based on its ticker.
3. Deploy recovery and referral APIs only after selecting a backend host, PostgreSQL service and authentication provider; keep credentials server-side.
4. Add end-to-end tests, abuse/rate-limit controls, operational monitoring and an audited support/reward workflow.
5. Complete threat modelling, secure key storage design, dependency review, CSP, recovery testing and independent security audit before considering any mainnet support.

## Security requirements

- Never transmit recovery phrases or private keys to RPCs, explorers, analytics, or a backend.
- Never infer token contracts from a ticker or token name.
- Never show a testnet token as real USDT.
- The existing browser localStorage keystore is not hardware-backed secure storage.
- Do not use real funds or a valuable recovery phrase in this prototype.
- Mainnet sending remains disabled until a production key-storage design, compliance review and independent security review are complete.
- Blockchain transfers are generally irreversible; support tickets cannot guarantee recovery.
