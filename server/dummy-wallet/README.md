# CoinNova DNV wallet HTTP integration layer

This module mounts framework-compatible HTTP routes around the Dummy Wallet ledger service. It deliberately does not implement authentication itself: the host application must supply verified-session middleware and a separately enforced admin-role middleware.

## Route contract

- `GET /api/dummy-wallet` — creates the authenticated member's ledger wallet on first access and returns its one-time welcome-bonus result.
- `GET /api/dummy-wallet/history?limit=50` — returns only the authenticated member's own transactions (limit 1–100).
- `POST /api/dummy-wallet/transfers` — member-to-member ledger transfer. Requires an `Idempotency-Key` header and JSON `toWalletId`, `amount`, and `network`.
- `POST /api/dummy-wallet/admin/distributions` — master-supply distribution. Requires both authenticated-session and admin middleware, plus the service's independent `isAdmin` check.

## Host integration

Call `mountDummyWalletRoutes({ app, service, requireAuth, requireAdmin })` from the server bootstrap. The `requireAuth` middleware must validate a real session/token and set `req.auth.userId` from the verified identity only. The `requireAdmin` middleware must check an authoritative server-side role/allowlist. Never populate `req.auth` from request JSON, query parameters, or a client-supplied role.

Construct the ledger service with a real PostgreSQL pool and an `isAdmin(userId)` callback backed by the same authoritative admin identity source. Apply `schema.sql` through a migration account before accepting requests. Keep database credentials server-side; mount behind HTTPS, add origin/CSRF protection appropriate to the chosen session model, request-size limits, per-user/IP rate limits, monitoring, backups and retention controls.

Example (pseudocode; authentication provider and server bootstrap are intentionally host-specific):

```js
const { createDummyWalletService } = require('./service');
const { mountDummyWalletRoutes } = require('./http');
const service = createDummyWalletService({ pool, isAdmin: userId => adminDirectory.has(userId) });
mountDummyWalletRoutes({ app, service, requireAuth: verifiedSession, requireAdmin: adminRole });
```

The middleware names above are host-provided functions, not built-in authentication. Until a real provider, database, admin directory, HTTPS host and deployment are configured, these routes are an integration layer only and no shared wallet is live.

## Value and network disclosure

DNV means **Demo No Value**. The ledger is an internal learning simulation, not Tether USDT or a blockchain network. Balances cannot be deposited, withdrawn, redeemed, exchanged or broadcast. Network labels are educational labels only.
