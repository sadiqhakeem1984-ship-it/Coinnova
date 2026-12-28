# BTC Signet and TRON Nile Send Safety Gate

This document is the implementation and release checklist for adding native testnet sends. It does not enable transfers by itself.

## Bitcoin Signet (BTC)

- [ ] Resolve confirmed and unconfirmed UTXOs from a Signet explorer; reject malformed or duplicate outpoints.
- [ ] Verify every selected UTXO belongs to the locally derived wallet and is spendable.
- [ ] Build a SegWit transaction using the existing BIP-84 Signet derivation path.
- [ ] Estimate fee from a current Signet fee-rate source and transaction virtual size; show the fee and change output before signing.
- [ ] Select inputs without allowing amount plus fee to exceed spendable balance.
- [ ] Sign locally; never transmit mnemonic, private key, or signing material to an API.
- [ ] Verify the signed transaction and destination/change outputs before broadcast.
- [ ] Broadcast only to Signet; verify returned txid and show explorer status.
- [ ] Handle stale UTXOs, fee changes, dust, insufficient funds, rate limits, and broadcast failures.

## TRON Nile (TRX)

- [ ] Validate Base58Check recipient address and reject malformed or mainnet-only assumptions.
- [ ] Confirm the connected node is TRON Nile before creating a transaction.
- [ ] Query account resources and estimate bandwidth/energy or the applicable network fee.
- [ ] Check available TRX against amount and estimated fee, retaining a safe fee margin.
- [ ] Build and sign locally with the locally derived TRON key; never send key material to TronGrid.
- [ ] Show network, recipient, amount, and fee/resource estimate in a mandatory confirmation.
- [ ] Broadcast only to Nile and verify the returned transaction ID and receipt.
- [ ] Handle unactivated recipients, insufficient resources, stale transactions, node errors, and rate limits.

## Shared release gates

- [ ] Add deterministic unit tests for address validation, amount precision, fee arithmetic, and transaction construction.
- [ ] Add mocked integration tests for RPC/explorer failures and wrong-network responses.
- [ ] Ensure cancellation never broadcasts a transaction.
- [ ] Ensure no real BTC/TRX mainnet endpoint is used by testnet send code.
- [ ] Run repository validation and deployment checks before merge.
- [ ] Keep USDT disabled until each official test-token contract is verified and independently tested.

## Current status

BTC Signet and TRON Nile currently have address derivation and read-only balance/history only. This checklist is a safety gate, not a claim that sending is implemented or ready.
