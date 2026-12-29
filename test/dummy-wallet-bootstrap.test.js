'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAllowedOrigins, createOriginGuard } = require('../server/dummy-wallet/bootstrap');

function response() {
  return { code: 200, body: null, status(value) { this.code = value; return this; }, json(value) { this.body = value; return this; } };
}

test('origin allowlist requires exact HTTPS origins', () => {
  assert.deepEqual([...parseAllowedOrigins('https://wallet.example,https://admin.example')], [
    'https://wallet.example', 'https://admin.example'
  ]);
  assert.throws(() => parseAllowedOrigins(''), /at least one/);
  assert.throws(() => parseAllowedOrigins('http://wallet.example'), /HTTPS/);
  assert.throws(() => parseAllowedOrigins('https://wallet.example/path'), /exact HTTPS origins/);
});

test('POST requests require an exact trusted Origin', () => {
  const guard = createOriginGuard(new Set(['https://wallet.example']));
  let nextCalled = false;
  const allowed = response();
  guard({ method: 'POST', headers: { origin: 'https://wallet.example' } }, allowed, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  const missing = response();
  guard({ method: 'POST', headers: {} }, missing, () => assert.fail('must reject missing origin'));
  assert.equal(missing.code, 403);
  const hostile = response();
  guard({ method: 'POST', headers: { origin: 'https://evil.example' } }, hostile, () => assert.fail('must reject hostile origin'));
  assert.equal(hostile.code, 403);
});

test('non-mutating requests pass through the origin guard', () => {
  const guard = createOriginGuard(new Set(['https://wallet.example']));
  let nextCalled = false;
  guard({ method: 'GET', headers: {} }, response(), () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});
