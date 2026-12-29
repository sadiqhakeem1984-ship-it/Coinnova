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
  return {
    connectionString,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis: 10000,
    // TLS verification is on by default. Disable only for an explicitly local,
    // non-production PostgreSQL instance.
    ssl: env.PGSSL === 'disable' ? false : { rejectUnauthorized: true },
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
