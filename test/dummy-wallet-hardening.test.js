'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createDummyWalletService}=require('../server/dummy-wallet/service');

function makePool({duplicate=false}={}) {
  const calls=[];
  const sender={user_id:'member-a',wallet_id:'CN-DEMO-AAAAAAAAAAAA',role:'member',balance_minor:'5000'};
  const receiver={user_id:'member-b',wallet_id:'CN-DEMO-BBBBBBBBBBBB',role:'member',balance_minor:'5000'};
  const client={
    async query(sql,params=[]) {
      calls.push({sql:String(sql).replace(/\s+/g,' ').trim(),params});
      if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK')return {rowCount:0,rows:[]};
      if(sql.includes('pg_advisory_xact_lock'))return {rowCount:1,rows:[]};
      if(sql.includes('FROM dummy_wallet_transactions WHERE actor_user_id'))return duplicate?{rowCount:1,rows:[{id:'existing-tx'}]}:{rowCount:0,rows:[]};
      if(sql.includes('FROM dummy_wallet_accounts WHERE wallet_id'))return {rowCount:1,rows:[{user_id:'member-b',wallet_id:receiver.wallet_id}]};
      if(sql.includes('ORDER BY user_id FOR UPDATE'))return {rowCount:2,rows:[sender,receiver]};
      if(sql.includes('UPDATE dummy_wallet_accounts'))return {rowCount:1,rows:[]};
      if(sql.includes('INSERT INTO dummy_wallet_transactions'))return {rowCount:1,rows:[{id:'new-tx'}]};
      if(sql.includes('INSERT INTO dummy_wallet_audit_log'))return {rowCount:1,rows:[]};
      throw new Error('Unexpected SQL in test: '+sql);
    },
    release(){}
  };
  return {calls,connect:async()=>client};
}

test('member transfer serializes request keys and locks both accounts in deterministic order',async()=>{
  const pool=makePool();
  const service=createDummyWalletService({pool});
  const result=await service.transfer({actorUserId:'member-a',toWalletId:'CN-DEMO-BBBBBBBBBBBB',amount:'1.25',network:'DEMO-TRC20',idempotencyKey:'request-1'});
  assert.equal(result.duplicate,false);
  assert.equal(result.transactionId,'new-tx');
  const advisory=pool.calls.find(x=>x.sql.includes('pg_advisory_xact_lock'));
  assert.deepEqual(advisory.params,['member-a','request-1']);
  const prior=pool.calls.find(x=>x.sql.includes('FROM dummy_wallet_transactions WHERE actor_user_id'));
  assert.deepEqual(prior.params,['member-a','request-1']);
  const lock=pool.calls.find(x=>x.sql.includes('ORDER BY user_id FOR UPDATE'));
  assert.ok(lock,'sender and recipient must be locked in one ordered query');
  assert.deepEqual(lock.params,[['member-a','member-b']]);
  const insert=pool.calls.find(x=>x.sql.includes('INSERT INTO dummy_wallet_transactions'));
  assert.deepEqual(insert.params.slice(0,4),['member-a','request-1','member-a','member-b']);
});

test('a repeated actor-scoped idempotency key returns the prior transaction without a second transfer',async()=>{
  const pool=makePool({duplicate:true});
  const service=createDummyWalletService({pool});
  const result=await service.transfer({actorUserId:'member-a',toWalletId:'CN-DEMO-BBBBBBBBBBBB',amount:'1.25',network:'DEMO-TRC20',idempotencyKey:'request-1'});
  assert.deepEqual(result,{duplicate:true,transactionId:'existing-tx'});
  assert.equal(pool.calls.some(x=>x.sql.includes('FROM dummy_wallet_accounts WHERE wallet_id')),false);
  assert.equal(pool.calls.some(x=>x.sql.includes('UPDATE dummy_wallet_accounts')),false);
});
