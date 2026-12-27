'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRecoveryService, validateRecoveryRequest } = require('../server/recovery/service');

const valid = {
  network: 'ETH',
  txHash: 'a'.repeat(64),
  mistakenAddress: '0x' + '1'.repeat(40),
  amount: '12.5 USDT',
  returnAddress: '0x' + '2'.repeat(40),
  contact: 'help@example.com'
};

test('validates and normalizes a recovery request', () => {
  const result = validateRecoveryRequest({ ...valid, network: 'eth' });
  assert.equal(result.network, 'ETH');
  assert.equal(result.txHash, valid.txHash);
});

test('rejects unsupported networks, malformed hashes and missing fields', () => {
  assert.throws(() => validateRecoveryRequest({ ...valid, network: 'SOL' }), /Unsupported network/);
  assert.throws(() => validateRecoveryRequest({ ...valid, txHash: 'not-a-hash' }), /Transaction ID/);
  assert.throws(() => validateRecoveryRequest({ ...valid, returnAddress: 'bad address' }), /spaces/);
  assert.throws(() => validateRecoveryRequest({ ...valid, amount: '-10' }), /Amount format/);
});

test('creates a pending ticket using parameterized SQL', async () => {
  let captured;
  const pool = { query: async (sql, params) => {
    captured = { sql, params };
    return { rows: [{ ticket_id: params[0], network: params[2], tx_hash: params[3], status: 'pending' }] };
  }};
  const service = createRecoveryService({ pool, idFactory: () => 'ticket-123' });
  const result = await service.createTicket({ userId: 'user-1', request: valid });
  assert.equal(result.ticket_id, 'ticket-123');
  assert.equal(result.status, 'pending');
  assert.match(captured.sql, /VALUES \(\$1,\$2,\$3/);
  assert.equal(captured.params[1], 'user-1');
});

test('ticket lookup is scoped to the authenticated owner', async () => {
  let params;
  const pool = { query: async (_sql, values) => { params = values; return { rows: [] }; } };
  const service = createRecoveryService({ pool });
  assert.equal(await service.getTicket({ userId: 'user-1', ticketId: 'ticket-1' }), null);
  assert.deepEqual(params, ['ticket-1', 'user-1']);
});

test('requires an authenticated user before writing', async () => {
  const pool = { query: async () => { throw new Error('Must not query database'); } };
  const service = createRecoveryService({ pool });
  await assert.rejects(service.createTicket({ userId: '', request: valid }), /Authenticated user ID/);
});
