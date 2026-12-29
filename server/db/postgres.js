'use strict';

function requiredDatabaseUrl(env = process.env) {
  const value = env.DATABASE_URL;
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('DATABASE_URL is required. Configure it in the server environment, never in browser code.');
  }
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.'); }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL must use the postgres:// or postgresql:// scheme.');
  }
  if (!parsed.hostname || !parsed.pathname || parsed.pathname === '/') {
    throw new Error('DATABASE_URL must include a database host and database name.');
  }
  return value;
}

function createPostgresPool({ env = process.env, PoolClass } = {}) {
  const connectionString = requiredDatabaseUrl(env);
  let Pool = PoolClass;
  if (!Pool) {
    try { ({ Pool } = require('pg')); }
    catch { throw new Error('The pg package is required. Install dependencies with npm install.'); }
  }
  const production = env.NODE_ENV === 'production';
  const sslMode = env.PGSSLMODE || (production ? 'require' : 'disable');
  const ssl = sslMode === 'disable' ? false : { rejectUnauthorized: env.PGSSL_REJECT_UNAUTHORIZED !== 'false' };
  const max = Number(env.PGPOOL_MAX || 10);
  if (!Number.isInteger(max) || max < 1 || max > 50) throw new Error('PGPOOL_MAX must be an integer from 1 to 50.');
  return new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl
  });
}

module.exports = { requiredDatabaseUrl, createPostgresPool };
