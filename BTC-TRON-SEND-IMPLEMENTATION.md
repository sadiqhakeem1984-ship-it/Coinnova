# BTC Signet and TRON Nile Send Implementation Notes

This document records the verified SDK/protocol approach for the next implementation phase. It does not enable sending.

## Bitcoin Signet

- Wallet derivation remains BIP-84: `m/84'/1'/0'/0/0`; the current receive address is native SegWit P2WPKH.
- Use the audited `@scure/btc-signer` transaction library, pinned to an exact version and loaded as a browser ESM dependency only after its browser bundle and integrity/version are checked.
- Construct the P2WPKH payment using the compressed public key and explicit testnet parameters (`bech32: "tb"`, testnet P2PKH/P2SH prefixes). Never rely on a library mainnet default.
- Retrieve UTXOs only from the Signet Esplora endpoint. Validate txid, output index, value, status and duplicates; independently verify each output script matches the locally derived wallet script.
- Parse BTC amount as integer satoshis (8 decimals). Estimate fee from current Signet fee-rate data and the actual transaction virtual size. Show inputs, recipient output, change output, fee rate, fee and final change before signing.
- Build and sign locally. Check the finalized transaction's outputs and fee against the reviewed transaction before broadcasting to the Signet endpoint.
- Treat broadcast acceptance as pending, not confirmation. Track the returned txid and query Signet status.

## TRON Nile

- Use the official TRON transaction lifecycle: construct unsigned transaction, sign locally, broadcast signed transaction, then query solidified state and execution result.
- For a native TRX transfer, construct through Nile `/wallet/createtransaction`, using Base58 addresses consistently with `visible: true`.
- Verify the response contains a valid unsigned transaction and matching sender, recipient, amount and `txID`. Do not mutate the transaction payload after construction.
- Sign locally using a reviewed SDK flow (TronWeb `trx.sign`) with the wallet's locally decrypted key; never send the private key or mnemonic to TronGrid.
- Broadcast to Nile `/wallet/broadcasttransaction`. A `result: true` response is not final success.
- Confirm via `/walletsolidity/gettransactionbyid`; verify transaction type and transfer parameters. If not yet solidified, retain the txID and poll safely rather than constructing a duplicate transfer.
- Parse TRX as integer sun (6 decimals). Check available balance and estimated network/resource costs before confirmation.

## Shared release gates

- Unit tests for exact decimal conversion, address/network validation, UTXO selection, fee arithmetic, change/dust handling and transaction output integrity.
- Mocked integration tests for wrong-network endpoints, malformed explorer/node responses, stale UTXOs, timeout and ambiguous broadcast outcomes.
- Deterministic transaction vectors for signing and final serialization.
- Explicit user confirmation immediately before local signing; cancellation must not sign or broadcast.
- No production mainnet endpoints or real funds in this phase.

## Primary references

- scure-btc-signer README: https://github.com/paulmillr/scure-btc-signer
- TRON official sign/broadcast/solidification flow: https://developers.tron.network/docs/api-signature-and-broadcast-flow
- TRON official network endpoints: https://developers.tron.network/docs/connect-to-the-tron-network

