'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrationPath = path.join(__dirname, '..', 'supabase', 'migrations', '20261229110000_create_coinnova_dnv_ledger.sql');
const migration = fs.readFileSync(migrationPath, 'utf8');
const normalized = migration.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase();

test('Supabase migration creates the three DNV ledger tables', () => {
  for (const table of ['dummy_wallet_accounts', 'dummy_wallet_transactions', 'dummy_wallet_audit_log']) {
    assert.match(normalized, new RegExp('create table if not exists ' + table + '\\b'));
  }
});

test('Supabase migration enables RLS on every DNV ledger table', () => {
  for (const table of ['dummy_wallet_accounts', 'dummy_wallet_transactions', 'dummy_wallet_audit_log']) {
    assert.match(normalized, new RegExp('alter table ' + table + ' enable row level security'));
  }
});

test('migration does not expose ledger tables through permissive policies', () => {
  assert.doesNotMatch(normalized, /create policy/);
  assert.match(normalized, /on conflict \(user_id\) do nothing/);
  assert.match(normalized, /25600000000/);
});

test('demo ledger networks cannot be confused with production chain labels', () => {
  for (const network of ['demo-btc', 'demo-erc20', 'demo-trc20', 'demo-bep20']) {
    assert.ok(normalized.includes(network));
  }
  assert.doesNotMatch(normalized, /'btc'|'erc20'|'trc20'|'bep20'/);
});

const hardeningMigrationPath = path.join(__dirname, '..', 'supabase', 'migrations', '20261229130000_scope_dnv_idempotency_and_locking.sql');
const hardeningMigration = fs.readFileSync(hardeningMigrationPath, 'utf8')
  .split('\n').filter(line => !line.trim().startsWith('--')).join(' ').replace(/\s+/g, ' ').toLowerCase();

test('follow-up migration scopes idempotency to authenticated actor', () => {
  assert.ok(hardeningMigration.includes('add column if not exists actor_user_id text'));
  assert.ok(hardeningMigration.includes('alter column actor_user_id set not null'));
  assert.ok(hardeningMigration.includes('drop constraint if exists dummy_wallet_transactions_idempotency_key_key'));
  assert.ok(hardeningMigration.includes('unique index if not exists dummy_wallet_transactions_actor_idempotency_uidx'));
  assert.ok(hardeningMigration.includes('on dummy_wallet_transactions(actor_user_id, idempotency_key)'));
});
