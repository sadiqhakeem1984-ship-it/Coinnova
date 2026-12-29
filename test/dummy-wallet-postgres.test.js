'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { requiredDatabaseUrl, createPostgresPool } = require('../server/db/postgres');
const { migrateDummyWallet, LOCK_KEY } = require('../server/dummy-wallet/migrate');

const validEnv = { DATABASE_URL: 'postgresql://wallet:secret@db.example.test:5432/coinnova' };

test('requires a PostgreSQL DATABASE_URL', () => {
  assert.throws(() => requiredDatabaseUrl({}), /DATABASE_URL is required/);
  assert.throws(() => requiredDatabaseUrl({ DATABASE_URL: 'https://example.test/db' }), /postgres/);
  assert.equal(requiredDatabaseUrl(validEnv), validEnv.DATABASE_URL);
});

test('creates a bounded pool and enables TLS by default in production', () => {
  let config;
  class FakePool { constructor(value) { config = value; } }
  const pool = createPostgresPool({ env: { ...validEnv, NODE_ENV: 'production' }, PoolClass: FakePool });
  assert.ok(pool instanceof FakePool);
  assert.equal(config.max, 10);
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
  assert.equal(config.connectionTimeoutMillis, 10000);
});

test('allows explicit local non-TLS development and validates pool size', () => {
  let config;
  class FakePool { constructor(value) { config = value; } }
  createPostgresPool({ env: { ...validEnv, NODE_ENV: 'development', PGSSLMODE: 'disable', PGPOOL_MAX: '4' }, PoolClass: FakePool });
  assert.equal(config.ssl, false);
  assert.equal(config.max, 4);
  assert.throws(() => createPostgresPool({ env: { ...validEnv, PGPOOL_MAX: '100' }, PoolClass: FakePool }), /PGPOOL_MAX/);
});

test('migration runs under a transaction-scoped advisory lock and releases client', async () => {
  const calls=[];
  const client={
    async query(sql,args) { calls.push({sql:String(sql).slice(0,90),args}); return { rows:[] }; },
    release() { calls.push({release:true}); }
  };
  const pool={ async connect(){ return client; } };
  const result=await migrateDummyWallet({pool});
  assert.deepEqual(result,{migrated:true,schema:'dummy-wallet'});
  assert.equal(calls[0].sql,'BEGIN');
  assert.match(calls[1].sql,/pg_advisory_xact_lock/);
  assert.deepEqual(calls[1].args,[LOCK_KEY]);
  assert.match(calls[2].sql,/CREATE TABLE IF NOT EXISTS dummy_wallet_accounts/);
  assert.equal(calls[3].sql,'COMMIT');
  assert.deepEqual(calls[4],{release:true});
});

test('migration rolls back on schema failure and still releases client', async () => {
  const calls=[];
  const client={
    async query(sql) { calls.push(String(sql).slice(0,90)); if(String(sql).includes('CREATE TABLE')) throw new Error('migration error'); return {rows:[]}; },
    release(){calls.push('RELEASE');}
  };
  await assert.rejects(()=>migrateDummyWallet({pool:{async connect(){return client;}}}),/migration error/);
  assert.ok(calls.includes('ROLLBACK'));
  assert.equal(calls.at(-1),'RELEASE');
});
