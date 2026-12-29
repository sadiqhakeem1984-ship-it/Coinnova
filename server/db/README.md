# CoinNova DNV wallet PostgreSQL integration

## Database connection

The server uses the `pg` Node.js driver and reads `DATABASE_URL` only from the server process environment. Never place this value in HTML, browser JavaScript, Git commits, issue comments or chat messages.

Required environment:
- `DATABASE_URL`: PostgreSQL URL containing host, database name, username and password.
- `NODE_ENV=production` on the deployed server.
- TLS is enabled by default in production. Set `PGSSLMODE=disable` only for a trusted local development database. For managed databases, use the provider's TLS requirements and CA verification.
- Optional `PGPOOL_MAX` (1–50, default 10).

Install dependencies with `npm install`, then apply the idempotent dummy-wallet schema using `npm run db:migrate:dummy`. The migration takes a PostgreSQL transaction-scoped advisory lock so two deploys do not apply the same schema concurrently. It creates the demo ledger and seeds the master account with 256,000,000.00 simulated units if that account does not already exist.

## Server wiring

Create one pool per server process with `createPostgresPool()`, pass it to `createDummyWalletService({ pool, isAdmin })`, then mount the HTTP routes with the application's verified-session and admin middleware as described in `README.md`. Do not create a public endpoint that returns database connection details or accepts a user ID/role from request JSON.

## Important deployment limitation

This repository currently has no deployed API host, configured PostgreSQL instance, authentication provider, or trusted admin directory. This commit supplies the database driver, environment-based pool factory, migration runner and tests; it does not create a database account or deploy a server. Live cross-device send/receive must not be announced until the user configures a managed PostgreSQL database and server secrets, deploys the API, and completes authenticated end-to-end tests.

DNV means **Demo No Value**. All ledger balances and transfers are simulated, have no cash value, and are not Tether USDT or blockchain transactions.
