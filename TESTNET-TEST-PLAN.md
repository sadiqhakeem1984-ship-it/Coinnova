# CoinNova Testnet Phase 1

## Environment lock
- This phase is testnet-only. Mainnet RPCs, mainnet chain IDs, and real-asset deposits are out of scope.
- Never use a valuable recovery phrase or send real funds to this prototype.
- Current interactive transaction support: native ETH on Ethereum Sepolia and native tBNB on BNB Smart Chain Testnet.
- Bitcoin Signet, Tron Nile, and USDT test-token flows are not yet implemented. Do not advertise them as supported.

## Phase 1 acceptance checklist
- [ ] Create a fresh test wallet and confirm the recovery phrase is displayed only during creation.
- [ ] Import a disposable test wallet and confirm its address matches the expected address.
- [ ] Confirm encrypted-wallet unlock succeeds with the correct password and fails with an incorrect password.
- [ ] Confirm lock hides wallet controls and a later unlock restores access.
- [ ] Confirm Sepolia address and balance load; verify RPC errors are clearly shown.
- [ ] Confirm BNB Smart Chain Testnet address and balance load; verify chain ID is 97.
- [ ] On test funds only, review and send a small native transfer on each supported testnet; verify the transaction hash and confirmation.
- [ ] Reject invalid recipient addresses, zero/negative amounts, and malformed amounts.
- [ ] Verify the UI labels all balances and transfers as testnet assets.
- [ ] Run repository syntax, referral policy, and HTML smoke tests.

## Known limitations / blockers
- Browser localStorage encrypted JSON is a prototype keystore, not hardware-backed secure storage.
- No independent security audit has been completed.
- No BTC, TRX, or USDT token derivation, balance, transfer, or history implementation exists yet.
- No live referral payout is enabled; the referral backend foundation does not create payable balances.
- Public RPC endpoints may rate-limit or be unavailable; production-grade provider configuration is not included.

## Exit criteria
Phase 1 is complete only after all applicable checks above pass, known limitations are documented, and test evidence is reviewed. Passing testnet checks does not authorize mainnet activation. Mainnet requires a separate production security design, independent audit, legal/compliance review, and explicit release approval.
