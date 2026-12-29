'use strict';

const { createPostgresPool, checkPostgres } = require('./postgres');
const { createDummyWalletService } = require('./service');
const { mountDummyWalletRoutes } = require('./http');
const { createSupabaseAuthMiddleware } = require('./supabase-auth');

function parseAllowedOrigins(value = '') {
  const origins = new Set();
  for (const entry of String(value).split(',').map(item => item.trim()).filter(Boolean)) {
    let url;
    try { url = new URL(entry); } catch { throw new Error('COINNOVA_DNV_ALLOWED_ORIGINS must contain valid origins.'); }
    if (url.origin !== entry || (url.protocol !== 'https:' && url.hostname !== 'localhost')) {
      throw new Error('Allowed origins must be exact HTTPS origins (localhost is allowed for local development).');
    }
    origins.add(url.origin);
  }
  if (!origins.size) throw new Error('COINNOVA_DNV_ALLOWED_ORIGINS must contain at least one trusted web origin.');
  return origins;
}

function createOriginGuard(allowedOrigins) {
  if (!(allowedOrigins instanceof Set) || !allowedOrigins.size) {
    throw new TypeError('A non-empty trusted origin allowlist is required.');
  }
  return function originGuard(req, res, next) {
    // This API is intended for the CoinNova web client. Require an exact Origin
    // on state-changing requests to block cross-site browser submissions.
    if (req.method === 'POST') {
      const origin = req.headers && req.headers.origin;
      if (typeof origin !== 'string' || !allowedOrigins.has(origin)) {
        return res.status(403).json({ error: 'Request origin is not allowed.' });
      }
    }
    return next();
  };
}

function mountCoinNovaDummyWallet({ app, env = process.env, Pool, fetchImpl } = {}) {
  if (!app || typeof app.get !== 'function' || typeof app.post !== 'function' || typeof app.use !== 'function') {
    throw new TypeError('An Express-compatible app with use/get/post methods is required.');
  }
  const allowedOrigins = parseAllowedOrigins(env.COINNOVA_DNV_ALLOWED_ORIGINS);
  const auth = createSupabaseAuthMiddleware({
    supabaseUrl: env.SUPABASE_URL,
    anonKey: env.SUPABASE_ANON_KEY,
    adminUserIds: env.COINNOVA_DNV_ADMIN_USER_IDS,
    fetchImpl
  });
  const pool = createPostgresPool({ env, Pool });
  const service = createDummyWalletService({ pool, isAdmin: auth.isAdmin });
  app.use('/api/dummy-wallet', createOriginGuard(allowedOrigins));
  mountDummyWalletRoutes({
    app,
    service,
    requireAuth: auth.requireAuth,
    requireAdmin: auth.requireAdmin
  });
  return {
    pool,
    service,
    auth,
    async checkReady() { return checkPostgres(pool); },
    async close() { await pool.end(); }
  };
}

module.exports = { parseAllowedOrigins, createOriginGuard, mountCoinNovaDummyWallet };
