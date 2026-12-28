# CoinNova Android key-custody architecture (security gate)

**Status: initial Android Keystore vault implementation exists on PR #27; this design remains the security target and the implementation is not production-ready.**
**Current app remains a browser/testnet prototype. Do not import real funds or use a recovery phrase in an unreviewed build.**

## Decision

The Android app must own wallet secrets in a native Kotlin security module. JavaScript/WebView must never receive a mnemonic, seed, private key, decrypted extended private key, or a generic arbitrary-bytes signing capability.

Use Android Keystore to create a non-exportable AES-256-GCM wrapping key. Encrypt the wallet seed-derived secret in app-private storage. Persist only ciphertext, a fresh random 96-bit IV, format/version metadata, and non-secret public wallet metadata. The wrapping key stays non-exportable in Android Keystore. Require per-operation strong-biometric authentication for key use through AndroidX BiometricPrompt with a Keystore-backed CryptoObject. The initial implementation is biometric-only; do not claim device-credential fallback. Adding a credential fallback requires a separately designed and tested key/authentication flow. Authentication-bound keys can be invalidated when biometric enrollment changes; handle that state without deleting the user's encrypted backup or implying that the seed is recoverable from the device. The new BiometricKeyVault backs a separate BiometricSecretStore with CryptoObject-gated encrypt/decrypt callbacks, bounded versioned envelope parsing, AtomicFile writes, and temporary-buffer clearing. The draft native-biometric-wallet-import branch adds BiometricWalletImport: it validates a BIP-39 test phrase, derives only the public Ethereum address, and writes the phrase into the biometric store only after strong-biometric approval. The test-only MainActivity now creates independent random 12-word Ethereum Sepolia and TRON Nile wallets, each stored in a separate biometric-gated record with a chain-specific BIP-44 path. It also restores either wallet from a user-entered BIP-39 phrase, derives the matching public address, and refuses to overwrite an existing wallet record. Newly generated recovery phrases are displayed once in a FLAG_SECURE native dialog after encryption so the user can write them offline. This is still a test-stage integration, not a production wallet flow: never use real funds in this build. Existing KeystoreVault records are not migrated, and no transaction signing or WebView wallet bridge is implemented.

The native module owns wallet create/restore/import, seed derivation, address derivation, transaction validation, signing, lock state, and secure deletion. The WebView receives only public addresses, balances/history, transaction review summaries, transaction IDs, and sanitized error codes. PR #30 adds a typed native ETH transfer signer, digest-bound one-use approval, a native confirmation dialog, and an HTTPS Sepolia JSON-RPC broadcaster that verifies eth_chainId and the returned transaction hash. The signing/broadcast classes are not yet wired into the test-only MainActivity or a production UI; no live testnet transaction has been submitted. Mnemonic normalization creates managed-runtime Strings that cannot be reliably zeroized, and derived BigInteger key material also cannot be reliably erased.

## Trust boundaries and API rules

- WebView/JavaScript is untrusted presentation code. Assume XSS, dependency compromise, malicious remote content, and bridge invocation attempts.
- Native bridge is a narrow, versioned interface. Expose typed operations such as createWallet, restoreWallet, getPublicAddresses, signApprovedTransaction, lockWallet, and deleteWallet; do not expose raw key material or arbitrary signing.
- signApprovedTransaction accepts a typed chain/network/transaction intent, not arbitrary serialized bytes. Native code independently validates chain ID/network, sender address, destination, asset/contract allowlist, exact integer amount, nonce/UTXO inputs, fee bounds, and transaction structure before signing.
- The transaction review screen must show the exact network, sender, recipient, asset, amount, and fee derived from the native-validated intent. Require fresh explicit user confirmation tied to a one-time transaction digest. Reject altered/replayed intents.
- Never load remote scripts or remote HTML into the privileged wallet WebView. Bundle local assets, use a strict Content Security Policy, disable WebView debugging in release, block cleartext traffic, validate every deep link/intent, and do not expose permissive JavaScript interfaces.
- No secret in logs, analytics, crash reports, clipboard, notifications, screenshots, backups, or support exports. Avoid copying recovery words; if unavoidable for a user-initiated export, require explicit warning and re-authentication.
- Use Android backup/data-extraction rules to exclude encrypted wallet material unless a separately designed, user-controlled encrypted backup flow is implemented and audited. Keystore keys are device-bound and are not restored by Android backup.
- Lock on app background/screen lock according to a short, documented policy. Clear decrypted secret buffers as far as platform APIs permit; do not claim perfect memory erasure on a managed runtime.

## Storage format and cryptographic requirements

- Generate a random 256-bit seed-encryption key only inside Android Keystore; mark it non-exportable and AES/GCM/NoPadding.
- Use a fresh cryptographically random 96-bit IV for every encryption with the same key. Never reuse an IV. Store the GCM authentication tag with ciphertext.
- Bind version, wallet identifier, and derivation scheme as authenticated additional data (AAD), so ciphertext cannot be swapped between wallet records or formats.
- Use a versioned, strictly parsed envelope. Reject unknown versions, malformed IVs, truncated ciphertext, and authentication failures. Do not fall back to plaintext or weak encryption.
- Do not invent a custom mnemonic format. Use established BIP-39/BIP-32 implementations with pinned versions and known test vectors; validate checksum and derivation paths.
- Recovery phrase is the user's recovery mechanism. Device Keystore protection is not a substitute for a verified offline recovery phrase. Never send recovery material to a server.

## Import and migration from the current web prototype

The current browser prototype stores an encrypted ethers JSON wallet in localStorage, and its unlocked JavaScript runtime handles mnemonic/private-key operations. That is not an acceptable production mobile custody boundary.

Migration must be explicit and user-controlled:
1. Explain that the old browser wallet and new Android secure wallet are separate storage systems.
2. Require the user to verify that their recovery phrase is backed up before migration; never read or scrape browser localStorage automatically.
3. Restore/import inside the native module, validate the phrase/checksum, derive expected public addresses, and show the addresses for user confirmation.
4. Encrypt secret material with the Android Keystore key and verify decryption/authentication before marking migration complete.
5. Keep the old wallet untouched until the user confirms the new wallet works and has safely recorded recovery information. Do not delete or overwrite the old data automatically.
6. Provide a tested failure/retry path that never leaves a partially imported wallet presented as ready.

## Threat model and mandatory tests

| Threat | Required control / test |
|---|---|
| XSS or compromised web dependency | No secrets cross bridge; hostile JS cannot invoke arbitrary signing; strict CSP and local-only assets |
| Malicious bridge arguments | Typed schema, size limits, allowlists, strict parsing, reject unknown fields and replayed request IDs |
| Device backup/restore | Encrypted payload excluded by default; restored app reports missing device key safely |
| Biometric enrollment/device lock change | Handle Keystore key invalidation; recovery phrase restore path; no silent reset |
| Ciphertext/IV tampering | AES-GCM authentication fails closed; wallet remains locked |
| Transaction substitution | Native revalidation and digest-bound confirmation; tests alter recipient, amount, network, fee and nonce |
| Logs/crash/clipboard leakage | Automated log scans and instrumentation tests with sentinel secrets |
| App background/screenshot | Lock policy and sensitive-screen protections tested on supported Android versions |
| Dependency/supply-chain attack | Pinned dependencies, SBOM, vulnerability scan, reproducible build and independent review |
| Rooted/debugged device | Document residual risk; detect/debug policy without claiming root detection guarantees safety |

## Implementation sequence (do not skip)

1. Create a native Android project with pinned Gradle/Android Gradle Plugin/Kotlin/SDK versions and CI build.
2. Complete and independently review the Kotlin Keystore storage module. The PR #27 foundation currently covers encrypt/decrypt, per-wallet key isolation, fresh GCM IVs, ciphertext tamper rejection, bounded envelope parsing, and delete behavior. A separate strong-biometric CryptoObject key foundation, biometric-gated record store, native synthetic-data smoke screen, and envelope policy tests now exist. They are not yet the production wallet's active custody path. Add safe migration, key invalidation, backup/restore, biometric prompt instrumentation, and supported-device coverage. No chain signing yet.
3. Add native BIP-39/BIP-32 derivation and verify published test vectors against the current implementation.
4. Add typed chain-specific transaction-intent validators and native signing one chain at a time. PR #30 is a draft native ETH/Sepolia first slice: it supports only 21,000-gas native ETH transfers, requires biometric unlock, reviews exact fields and binds a one-shot approval. The HTTPS broadcaster checks the endpoint is Sepolia before sending and verifies the returned hash. It is not yet connected to a user-facing send flow and no testnet transaction has been broadcast. No generic signing endpoint.
5. Build a minimal WebView shell with local assets, strict CSP, narrow bridge and hostile-input tests.
6. Add device matrix tests, independent mobile wallet security review, and fix all critical/high findings before any production network is enabled.
7. Only then prepare signed AAB, Play App Signing, privacy/Data safety disclosures, internal testing and policy review.

## Release blockers

- [ ] Native Android project and reproducible CI build exist.
- [ ] Keystore storage module passes instrumentation tests on supported Android versions, including device-authentication gating, key invalidation, backup/restore and failure recovery.
- [ ] No mnemonic/seed/private key crosses into JavaScript or WebView.
- [ ] Native transaction validation and confirmation are independently tested per chain. PR #30 adds initial Ethereum ETH transfer policy tests and a native review dialog; emulator CI and end-to-end tests remain pending.
- [ ] Backup, migration, device-loss and key-invalidation flows are tested. The test-only screen now has separate Sepolia and TRON Nile create/restore paths; device/emulator recovery tests and independent review remain required.
- [ ] Security review/audit findings are resolved.
- [ ] Privacy policy and Play Data safety disclosures match actual implementation.
- [ ] Signed AAB passes internal testing before any public release.

**Do not merge a cosmetic wrapper or enable mainnet just because the app builds.** A passing build is not evidence of secure key custody.