'use strict';

const express = require('express');
const { mountCoinNovaDummyWallet } = require('./bootstrap');

function createCorsMiddleware(allowedOrigins) {
  return function corsMiddleware(req, res, next) {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      if (!origin || !allowedOrigins.has(origin)) {
        return res.status(403).json({ error: 'Request origin is not allowed.' });
      }
      return res.status(204).end();
    }
    return next();
  };
}

function createServer({ env = process.env, Pool, fetchImpl } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb', strict: true }));

  // Use the same exact-origin allowlist for CORS and state-changing requests.
  const { parseAllowedOrigins } = require('./bootstrap');
  const allowedOrigins = parseAllowedOrigins(env.COINNOVA_DNV_ALLOWED_ORIGINS);
  app.use(createCorsMiddleware(allowedOrigins));

  const wallet = mountCoinNovaDummyWallet({ app, env, Pool, fetchImpl });
  // Liveness must not depend on external services: Render uses this endpoint
  // to decide whether the Node process has started and can accept traffic.
  app.get('/healthz', (_req, res) => res.status(200).json({ status: 'ok' }));

  // Readiness separately reports whether the database is reachable.
  app.get('/readyz', async (_req, res) => {
    try {
      const ready = await wallet.checkReady();
      if (!ready) return res.status(503).json({ status: 'not_ready' });
      return res.status(200).json({ status: 'ready' });
    } catch (error) {
      // Log only the PostgreSQL/network error code and error class. Never log
      // connection strings, passwords, SQL, tokens, or raw upstream responses.
      const code = typeof error?.code === 'string' ? error.code : 'no-code';
      const errorType = typeof error?.name === 'string' ? error.name : 'Error';
      console.error(`[CoinNova DNV] Readiness check failed: ${errorType} (${code})`);
      return res.status(503).json({ status: 'not_ready' });
    }
  });

  app.use((error, _req, res, _next) => {
    // Do not leak stack traces, credentials, SQL or upstream auth responses.
    if (error && error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' });
    }
    return res.status(400).json({ error: 'Invalid request.' });
  });

  return { app, wallet };
}

if (require.main === module) {
  let runtime;
  let shuttingDown = false;
  try {
    runtime = createServer();
    const port = Number(process.env.PORT || 10000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('PORT must be a valid TCP port.');
    }
    const server = runtime.app.listen(port, '0.0.0.0', () => {
      console.log(`[CoinNova DNV] API listening on port ${port}`);
    });
    const shutdown = signal => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[CoinNova DNV] Received ${signal}; shutting down.`);
      server.close(async () => {
        try { await runtime.wallet.close(); process.exit(0); }
        catch { process.exit(1); }
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('[CoinNova DNV] Startup failed:', error.message);
    process.exitCode = 1;
  }
}

module.exports = { createCorsMiddleware, createServer };
