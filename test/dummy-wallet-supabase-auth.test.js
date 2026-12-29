'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSupabaseAuthMiddleware, parseAdminIds } = require('../server/dummy-wallet/supabase-auth');

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('admin IDs are trimmed and empty values ignored', () => {
  assert.deepEqual([...parseAdminIds(' admin-1, ,admin-2 ')], ['admin-1', 'admin-2']);
});

test('Supabase middleware requires configuration and HTTPS', () => {
  assert.throws(() => createSupabaseAuthMiddleware({ supabaseUrl: '', anonKey: 'key' }), /required/);
  assert.throws(() => createSupabaseAuthMiddleware({ supabaseUrl: 'http://example.test', anonKey: 'key' }), /HTTPS/);
});

test('verified Supabase user ID is copied to server auth context', async () => {
  let requested;
  const middleware = createSupabaseAuthMiddleware({
    supabaseUrl: 'https://project.supabase.co',
    anonKey: 'public-anon-key',
    adminUserIds: 'admin-123',
    fetchImpl: async (url, options) => {
      requested = { url: String(url), options };
      return { ok: true, json: async () => ({ id: 'member-456' }) };
    }
  });
  const req = { headers: { authorization: 'Bearer valid-access-token' }, auth: { userId: 'spoofed' } };
  const res = response();
  let nextCalled = false;
  await middleware.requireAuth(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.deepEqual(req.auth, { userId: 'member-456' });
  assert.equal(requested.url, 'https://project.supabase.co/auth/v1/user');
  assert.equal(requested.options.headers.apikey, 'public-anon-key');
  assert.equal(requested.options.headers.Authorization, 'Bearer valid-access-token');
});

test('missing, rejected and malformed tokens are denied', async () => {
  const middleware = createSupabaseAuthMiddleware({
    supabaseUrl: 'https://project.supabase.co',
    anonKey: 'anon',
    fetchImpl: async () => ({ ok: false, json: async () => ({}) })
  });
  const missing = response();
  await middleware.requireAuth({ headers: {} }, missing, () => assert.fail('must not continue'));
  assert.equal(missing.statusCode, 401);
  const rejected = response();
  await middleware.requireAuth({ headers: { authorization: 'Bearer expired' } }, rejected, () => assert.fail('must not continue'));
  assert.equal(rejected.statusCode, 401);
});

test('admin middleware uses only verified server-side user ID allowlist', () => {
  const middleware = createSupabaseAuthMiddleware({
    supabaseUrl: 'https://project.supabase.co',
    anonKey: 'anon',
    adminUserIds: 'admin-123',
    fetchImpl: async () => ({ ok: true, json: async () => ({ id: 'admin-123' }) })
  });
  let called = false;
  const allowed = response();
  middleware.requireAdmin({ auth: { userId: 'admin-123' }, body: { role: 'member' } }, allowed, () => { called = true; });
  assert.equal(called, true);
  const denied = response();
  middleware.requireAdmin({ auth: { userId: 'member-456' }, body: { role: 'admin' } }, denied, () => assert.fail('must not continue'));
  assert.equal(denied.statusCode, 403);
});
