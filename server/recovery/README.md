# CoinNova recovery-ticket backend foundation

This module validates wrong-transfer recovery requests and persists them through a PostgreSQL-compatible pool. It supports authenticated ticket creation and owner-scoped status lookup.

## Current scope
- Validates network, transaction hash, recipient/return addresses, amount, and optional contact.
- Creates a pending ticket with a unique ID.
- Restricts ticket lookup to the authenticated owner.
- Uses parameterized SQL and a unique network/transaction constraint.

## Not yet a live support service
This is a backend service module and schema, not a deployed HTTP API. The static GitHub Pages wallet cannot connect to it until a backend host, database, authentication provider, and API URL are configured. No ticket is currently delivered to CoinNova support.

Before public use, deploy behind HTTPS; authenticate every request; add per-user/IP rate limits, CSRF protection where applicable, request-size limits, abuse monitoring, admin-only status updates, encrypted backups, retention/deletion policy, and an audited support workflow. Do not expose database credentials in browser code.

Never request or store recovery phrases, private keys, wallet passwords, or OTPs. Blockchain transfers are generally irreversible; a ticket is a request for assistance, not a reversal or refund guarantee.
