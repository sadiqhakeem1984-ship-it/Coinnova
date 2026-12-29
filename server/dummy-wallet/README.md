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

## PostgreSQL connection and schema setup

The repository now includes a PostgreSQL pool factory and a schema migration command:

- `server/dummy-wallet/postgres.js` validates `DATABASE_URL`, creates a bounded `pg` pool, enables certificate-verified TLS by default, and exposes a lightweight connection check.
- `server/dummy-wallet/migrate.js` applies `schema.sql` inside a transaction protected by a PostgreSQL advisory lock.
- `npm run db:migrate:dummy` runs the migration. Run it once as a dedicated migration role before starting the API; do not run schema migrations on every web request.

Configure the deployment environment (never commit these values):

- `DATABASE_URL`: private PostgreSQL connection URL from the hosting/database provider.
- `PGPOOL_MAX`: optional pool size, 1–50 (default 10).
- `PGPOOL_IDLE_TIMEOUT_MS`: optional idle timeout, 1000–300000 (default 30000).
- `PGSSL`: TLS verification is enabled by default. Set to `disable` only for a local, non-production database.

Example server bootstrap (provider-specific authentication middleware must still be supplied):

```js
const { createPostgresPool, checkPostgres } = require('./postgres');
const { createDummyWalletService } = require('./service');
const { mountDummyWalletRoutes } = require('./http');

const pool = createPostgresPool();
await checkPostgres(pool);
const service = createDummyWalletService({ pool, isAdmin: userId => adminDirectory.isAdmin(userId) });
mountDummyWalletRoutes({ app, service, requireAuth: verifiedSession, requireAdmin: adminRole });
```

The connection code is ready to configure, but no live database is connected by this code change alone. A real provider URL/credentials and a server deployment are still required. Keep `DATABASE_URL` in the hosting platform's encrypted environment/secrets, not in GitHub source, browser JavaScript, or chat. Use a least-privilege runtime DB role, separate migration credentials, private networking where available, backups, and monitoring.
