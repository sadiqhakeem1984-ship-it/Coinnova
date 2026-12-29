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

## Supabase Auth middleware

The repository now includes `server/dummy-wallet/supabase-auth.js`. It validates each bearer access token by asking the configured Supabase Auth endpoint (`GET /auth/v1/user`) and copies only the returned verified user ID into `req.auth.userId`. It does not trust user IDs or roles supplied in request bodies.

Configure these server-only environment values:

- `SUPABASE_URL`: project URL from Supabase project settings.
- `SUPABASE_ANON_KEY`: public/anon key used by the server to call the Auth user endpoint. Never expose a service-role key in the browser.
- `COINNOVA_DNV_ADMIN_USER_IDS`: comma-separated, server-controlled Supabase Auth user UUIDs allowed to use master-wallet distribution routes.

Example server bootstrap:

```js
const { createSupabaseAuthMiddleware } = require('./supabase-auth');
const { createPostgresPool } = require('./postgres');
const { createDummyWalletService } = require('./service');
const { mountDummyWalletRoutes } = require('./http');

const auth = createSupabaseAuthMiddleware();
const pool = createPostgresPool();
const service = createDummyWalletService({
  pool,
  isAdmin: async userId => auth.isAdmin ? auth.isAdmin(userId) : false
});
mountDummyWalletRoutes({
  app,
  service,
  requireAuth: auth.requireAuth,
  requireAdmin: auth.requireAdmin
});
```

The helper exposes `isAdmin(userId)` from the same explicit server-side allowlist for the ledger service. Do not rely on client metadata for admin privileges.

The Supabase Auth adapter and migration security invariants have automated Node tests in CI. This adapter is code-only until the Supabase URL, anon key, admin user ID and database credentials are configured in the hosting environment. Do not put secrets in GitHub files or chat. It still needs deployment and end-to-end testing against the actual project.

## Server bootstrap and browser-origin protection

The integration branch also includes `server/dummy-wallet/bootstrap.js`, which wires the PostgreSQL pool, Supabase Auth verifier, ledger service and HTTP routes into an Express-compatible app. It requires an exact trusted web-origin allowlist and rejects POST requests with a missing or untrusted `Origin`.

Additional server environment variable:

- `COINNOVA_DNV_ALLOWED_ORIGINS`: comma-separated exact HTTPS origins for the deployed CoinNova web app (for example, `https://wallet.example`). Do not include URL paths or wildcard origins.

Example:

```js
const express = require('express');
const { mountCoinNovaDummyWallet } = require('./server/dummy-wallet/bootstrap');

const app = express();
app.use(express.json({ limit: '16kb' }));
const dnv = mountCoinNovaDummyWallet({ app });
dnv.checkReady().then(ready => {
  if (!ready) throw new Error('CoinNova DNV database is not ready');
  app.listen(process.env.PORT || 3000);
}).catch(async error => {
  console.error('CoinNova DNV startup failed:', error.message);
  await dnv.close();
  process.exitCode = 1;
});
```

The hosting environment must supply these five required configuration values: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `COINNOVA_DNV_ADMIN_USER_IDS`, and `COINNOVA_DNV_ALLOWED_ORIGINS`. Keep all values in the host's encrypted environment/secret manager. The example assumes the host already provides Express; this repository does not yet select or configure a hosting provider.

Origin checking is a browser CSRF defense, not a substitute for HTTPS, a distributed rate limiter, request-size limits, secure session/token storage, monitoring, backups, or end-to-end tests. Add platform-level rate limits before public launch. No live server has been deployed by this code change.
