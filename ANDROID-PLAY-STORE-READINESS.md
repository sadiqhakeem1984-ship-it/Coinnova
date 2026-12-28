# CoinNova Android and Google Play release readiness

**Status: planning and engineering checklist only. CoinNova is not currently ready for Google Play or real funds.**

## Current architecture assessment

The current app is a static browser application (HTML, CSS and JavaScript) deployed as a GitHub Pages testnet preview. The main branch has no released Android project, Gradle wrapper, Android signing configuration, Play App Signing setup, or signed Android release. Draft PR #27 adds an initial native Android app module, Keystore vault foundation, and Android CI build; it is not merged or production-ready.

A native Android package must not simply expose the current web preview as a production wallet. Before choosing a wrapper or native implementation, complete a mobile threat model and validate secure key handling.

## Recommended release path

1. Keep the existing web preview explicitly testnet-only while the wallet is under development.
2. Evaluate a Capacitor Android shell as a packaging candidate, but do not ship until all wallet secrets are held in platform-backed secure storage (Android Keystore-backed design) and the bridge/WebView attack surface is reviewed. A plain WebView or browser localStorage is not acceptable for production private-key storage.
3. Separate development/testnet and production environments. Production networks must remain disabled until chain-specific implementations, independent review and compliance review are complete.
4. Add reproducible Android builds and CI only after the mobile architecture and security design are approved.
5. Produce a signed Android App Bundle (.aab), enroll in Play App Signing, and use an internal testing track before closed/open testing and production rollout.

## Android key-custody architecture

See [ANDROID-KEY-CUSTODY-DESIGN.md](./ANDROID-KEY-CUSTODY-DESIGN.md) for the native Android Keystore design, WebView trust boundary, migration rules, threat model, and mandatory security tests. The draft PR #27 adds an initial native Keystore vault. Device-authentication gating, key invalidation and backup/restore verification, native BIP-39/BIP-32 derivation, typed chain signing, device testing and independent review remain incomplete.

## Required engineering work before a Play submission

- Native Android project, Gradle wrapper, pinned SDK/toolchain and reproducible build.
- Unique permanent application ID and versioning policy.
- Android Keystore-backed key protection, biometric/device-lock policy, backup/restore threat review, and no secrets in logs, clipboard, analytics or crash reports.
- Deep-link and intent validation; strict network allowlist; secure external-link handling; WebView debugging disabled in release.
- Dependency/SBOM review, vulnerability scanning, automated tests, static analysis and independent wallet security audit.
- App icon, feature graphic, phone screenshots, store listing text, support contact and public privacy-policy URL.
- Accurate Data safety form, privacy disclosures, content rating, target audience and financial-services declarations as applicable.
- Play Console app access instructions for reviewers that do not expose any real seed phrase or private key.
- Internal test, closed test if required by the account/policy, crash monitoring and staged rollout plan.

## Product and policy gates

- Do not claim that CoinNova supports live trading, futures execution, live prices, referral payouts or recovery of mistaken transfers until those systems exist and are verified.
- Do not advertise testnet balances as money or real crypto assets.
- A recovery-request form cannot reverse a blockchain transaction or guarantee a refund.
- Review current Google Play policies for financial features, cryptocurrency exchanges/software wallets, user data, and target API requirements immediately before submission. Store acceptance is decided by Google, not guaranteed by this project.

## Release acceptance checklist

- [ ] Native Android app builds reproducibly in CI.
- [ ] Production key custody design reviewed and tested on supported Android versions.
- [ ] No private keys or recovery phrases stored in browser localStorage.
- [ ] All supported networks and transaction paths independently reviewed and end-to-end tested.
- [ ] Mainnet send/receive safety controls and transaction confirmation verified.
- [ ] Privacy policy, Data safety answers and Play listing match actual app behavior.
- [ ] Signed AAB uploaded to Play internal testing and tested on physical devices.
- [ ] Security audit findings resolved; incident/support process ready.
- [ ] Google Play review completed before public availability.

## Current status

This document records the release requirements; PR #27 currently builds a debug APK in CI but does not provide a signed release AAB or imply Play Store approval. The existing GitHub Pages build remains a testnet prototype only.
