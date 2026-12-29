'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ROUTES, createDummyWalletHandlers, mountDummyWalletRoutes } = require('../server/dummy-wallet/http');

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}
function request({ userId='member-1', body={}, headers={}, query={} }={}) {
  return { auth: userId ? { userId } : null, body, headers, query };
}
function serviceStub() {
  const calls = [];
  return {
    calls,
    async getOrCreateWallet(userId) { calls.push(['wallet',userId]); return { walletId:'CN-DEMO-ABCDEF123456',balance:'50.00',demo:true }; },
    async getHistory(userId,limit) { calls.push(['history',userId,limit]); return []; },
    async transfer(args) { calls.push(['transfer',args]); return { duplicate:false,transactionId:'tx-1' }; },
    async adminDistribute(args) { calls.push(['admin',args]); return { duplicate:false,transactionId:'tx-2' }; }
  };
}

test('mount requires verified-session and admin middleware',()=>{
  assert.throws(()=>mountDummyWalletRoutes({app:{get(){},post(){}},service:serviceStub()}),/middleware/);
});
test('mounts wallet routes behind authentication and admin distribution behind both guards',()=>{
  const routes=[];
  const app={get:(path,...handlers)=>routes.push(['GET',path,handlers]),post:(path,...handlers)=>routes.push(['POST',path,handlers])};
  const auth=()=>{}, admin=()=>{}, service=serviceStub();
  mountDummyWalletRoutes({app,service,requireAuth:auth,requireAdmin:admin});
  assert.equal(routes.length,4);
  assert.deepEqual(routes.map(r=>r[1]),Object.values(ROUTES));
  assert.equal(routes[0][2][0],auth);
  assert.equal(routes[3][2][0],auth);
  assert.equal(routes[3][2][1],admin);
});
test('wallet endpoint derives member identity only from verified session',async()=>{
  const service=serviceStub(), h=createDummyWalletHandlers({service}), res=response();
  await h.getWallet({auth:{userId:'verified-user'},body:{userId:'attacker-user'}},res);
  assert.equal(res.statusCode,200);
  assert.deepEqual(service.calls[0],['wallet','verified-user']);
});
test('wallet endpoint rejects missing verified identity',async()=>{
  const service=serviceStub(), h=createDummyWalletHandlers({service}), res=response();
  await h.getWallet(request({userId:null}),res);
  assert.equal(res.statusCode,401);
  assert.equal(service.calls.length,0);
});
test('history validates bounded integer limit',async()=>{
  const service=serviceStub(), h=createDummyWalletHandlers({service}), res=response();
  await h.getHistory(request({query:{limit:'101'}}),res);
  assert.equal(res.statusCode,400);
  assert.equal(service.calls.length,0);
});
test('member transfer takes sender from session and idempotency key from header',async()=>{
  const service=serviceStub(), h=createDummyWalletHandlers({service}), res=response();
  await h.transfer(request({userId:'member-A',body:{userId:'member-B',fromUserId:'master',toWalletId:'CN-DEMO-RECIPIENT',amount:'5.00',network:'DEMO-TRC20'},headers:{'idempotency-key':'req-123'}}),res);
  assert.equal(res.statusCode,200);
  assert.deepEqual(service.calls[0],['transfer',{actorUserId:'member-A',toWalletId:'CN-DEMO-RECIPIENT',amount:'5.00',network:'DEMO-TRC20',idempotencyKey:'req-123'}]);
});
test('member transfer requires an idempotency key',async()=>{
  const service=serviceStub(), h=createDummyWalletHandlers({service}), res=response();
  await h.transfer(request(),res);
  assert.equal(res.statusCode,400);
  assert.equal(service.calls.length,0);
});
test('admin distribution identity is taken from verified session',async()=>{
  const service=serviceStub(), h=createDummyWalletHandlers({service}), res=response();
  await h.adminDistribute(request({userId:'verified-admin',body:{adminUserId:'spoofed',toWalletId:'CN-DEMO-MEMBER',amount:'10',network:'DEMO-ERC20'},headers:{'idempotency-key':'admin-req'}}),res);
  assert.equal(res.statusCode,200);
  assert.deepEqual(service.calls[0],['admin',{adminUserId:'verified-admin',toWalletId:'CN-DEMO-MEMBER',amount:'10',network:'DEMO-ERC20',idempotencyKey:'admin-req'}]);
});
test('database errors are masked from API responses',async()=>{
  const service=serviceStub();
  service.getOrCreateWallet=async()=>{const error=new Error('secret SQL connection string');error.code='08006';throw error;};
  const h=createDummyWalletHandlers({service}),res=response();
  await h.getWallet(request(),res);
  assert.equal(res.statusCode,500);
  assert.doesNotMatch(res.body.error,/secret|SQL/);
});
