'use strict';

function readPostgresConfig(env = process.env) {
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required for the CoinNova DNV database.');
  let parsed;
  try { parsed = new URL(connectionString); } catch { throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.'); }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error('DATABASE_URL must use postgres:// or postgresql://.');
  const max = Number(env.PGPOOL_MAX || 10);
  if (!Number.isInteger(max) || max < 1 || max > 50) throw new Error('PGPOOL_MAX must be an integer from 1 to 50.');
  const idleTimeoutMillis = Number(env.PGPOOL_IDLE_TIMEOUT_MS || 30000);
  if (!Number.isInteger(idleTimeoutMillis) || idleTimeoutMillis < 1000 || idleTimeoutMillis > 300000) {
    throw new Error('PGPOOL_IDLE_TIMEOUT_MS must be from 1000 to 300000.');
  }

  // node-postgres lets URL SSL parameters replace the explicit ssl object.
  // Remove those URL parameters so the verified TLS policy and optional CA
  // below cannot be silently overridden by sslmode/sslrootcert in DATABASE_URL.
  for (const key of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) parsed.searchParams.delete(key);
  const safeConnectionString = parsed.toString();
  const ca = typeof env.PGSSL_CA_CERT === 'string' ? env.PGSSL_CA_CERT.trim() : '';
  if (ca && !ca.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error('PGSSL_CA_CERT must contain a PEM-encoded CA certificate.');
  }

  return {
    connectionString: safeConnectionString,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis: 10000,
    // TLS verification stays enabled. PGSSL_CA_CERT is the trusted Supabase
    // root CA PEM supplied by the operator, never a certificate from a browser
    // warning or an unverified source.
    ssl: env.PGSSL === 'disable' ? false : {
      rejectUnauthorized: true,
      ...(ca ? { ca } : {})
    },
    application_name: 'coinnova-dnv-wallet'
  };
}

function createPostgresPool({ env = process.env, Pool } = {}) {
  const config = readPostgresConfig(env);
  const PgPool = Pool || require('pg').Pool;
  const pool = new PgPool(config);
  pool.on('error', error => {
    // Do not log credentials or connection strings.
    console.error('[CoinNova DNV] PostgreSQL idle-client error:', error.message);
  });
  return pool;
}

async function checkPostgres(pool) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('A PostgreSQL pool is required.');
  const result = await pool.query('SELECT 1 AS connected');
  return result.rows[0]?.connected === 1;
}

module.exports = { readPostgresConfig, createPostgresPool, checkPostgres };
