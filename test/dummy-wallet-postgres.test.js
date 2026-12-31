'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readPostgresConfig, createPostgresPool, checkPostgres } = require('../server/dummy-wallet/postgres');

test('requires a PostgreSQL URL and rejects other protocols', () => {
  assert.throws(() => readPostgresConfig({}), /DATABASE_URL is required/);
  assert.throws(() => readPostgresConfig({ DATABASE_URL: 'https://example.test/db' }), /postgres/);
});
test('uses verified TLS by default and bounded pool settings', () => {
  const config = readPostgresConfig({ DATABASE_URL: 'postgresql://user:pass@localhost:5432/coinnova' });
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
  assert.equal(config.max, 10);
  assert.equal(config.application_name, 'coinnova-dnv-wallet');
  assert.throws(() => readPostgresConfig({ DATABASE_URL: 'postgres://localhost/db', PGPOOL_MAX: '99' }), /PGPOOL_MAX/);
});
test('adds only a PEM CA while retaining strict TLS verification', () => {
  const ca = '-----BEGIN CERTIFICATE-----\npublic-test-ca\n-----END CERTIFICATE-----';
  const config = readPostgresConfig({
    DATABASE_URL: 'postgres://localhost/db?sslmode=require&application_name=from-url',
    PGSSL_CA_CERT: ca
  });
  assert.deepEqual(config.ssl, { rejectUnauthorized: true, ca });
  assert.equal(new URL(config.connectionString).searchParams.has('sslmode'), false);
  assert.equal(new URL(config.connectionString).searchParams.get('application_name'), 'from-url');
  assert.throws(() => readPostgresConfig({
    DATABASE_URL: 'postgres://localhost/db',
    PGSSL_CA_CERT: 'not-a-pem'
  }), /PEM-encoded CA/);
});
test('allows explicit TLS disable only when configured', () => {
  const config = readPostgresConfig({ DATABASE_URL: 'postgres://localhost/db', PGSSL: 'disable' });
  assert.equal(config.ssl, false);
});
test('creates pool with validated config and exposes a connection health check', async () => {
  let received;
  const listeners = {};
  const fakePool = {
    on: (event, callback) => { listeners[event] = callback; },
    query: async sql => { assert.equal(sql, 'SELECT 1 AS connected'); return { rows: [{ connected: 1 }] }; }
  };
  const pool = createPostgresPool({
    env: { DATABASE_URL: 'postgres://localhost/db' },
    Pool: class { constructor(config) { received = config; return fakePool; } }
  });
  assert.equal(received.ssl.rejectUnauthorized, true);
  assert.equal(await checkPostgres(pool), true);
  assert.equal(typeof listeners.error, 'function');
});
