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
