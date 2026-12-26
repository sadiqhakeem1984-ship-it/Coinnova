'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createReferralService, MINIMUM_DEPOSIT_CENTS } = require('../server/referrals/service');

function mockPool(handler) {
  const calls = [];
  const client = {
    query: async (sql, params=[]) => {
      calls.push({sql,params});
      if (['BEGIN','COMMIT','ROLLBACK'].includes(sql)) return {rowCount:0,rows:[]};
      return handler(sql,params,calls);
    },
    release: () => {}
  };
  return { calls, connect: async()=>client, query: async(sql,params=[])=>handler(sql,params,calls) };
}

test('policy constants encode the agreed $10 first-deposit threshold',()=>{
  assert.equal(MINIMUM_DEPOSIT_CENTS,1000);
});

test('code generation creates a unique uppercase code for the authenticated user',async()=>{
  const pool=mockPool(async(sql)=>{
    if(sql.startsWith('SELECT code FROM referral_codes')) return {rowCount:0,rows:[]};
    if(sql.startsWith('INSERT INTO referral_codes')) return {rowCount:1,rows:[]};
    throw new Error('Unexpected SQL: '+sql);
  });
  const service=createReferralService({pool,isEligibleJurisdiction:async()=>true});
  const code=await service.getOrCreateCode('user-1');
  assert.match(code,/^[A-F0-9]{12}$/);
});

test('referral claim rejects unverified accounts before database access',async()=>{
  const pool=mockPool(async()=>{throw new Error('Database should not be called');});
  const service=createReferralService({pool,isEligibleJurisdiction:async()=>true});
  await assert.rejects(service.claimCode({referredUserId:'new-user',code:'ABCDEF123456',accountVerified:false,jurisdiction:'IN'}),/verification/);
});

test('referral claim rejects jurisdictions unless explicitly allowed',async()=>{
  const pool=mockPool(async()=>{throw new Error('Database should not be called');});
  const service=createReferralService({pool});
  await assert.rejects(service.claimCode({referredUserId:'new-user',code:'ABCDEF123456',accountVerified:true,jurisdiction:'IN'}),/jurisdiction/);
});

test('self-referral is rejected',async()=>{
  const pool=mockPool(async(sql)=>{
    if(sql.startsWith('SELECT user_id,code')) return {rowCount:1,rows:[{user_id:'same-user',code:'ABCDEF123456'}]};
    throw new Error('Unexpected SQL: '+sql);
  });
  const service=createReferralService({pool,isEligibleJurisdiction:async()=>true});
  await assert.rejects(service.claimCode({referredUserId:'same-user',code:'ABCDEF123456',accountVerified:true,jurisdiction:'IN'}),/Self-referrals/);
});

test('deposit below $10 cannot qualify',async()=>{
  const pool=mockPool(async()=>{throw new Error('Database should not be called');});
  const service=createReferralService({pool});
  const result=await service.recordQualifyingDeposit({eventId:'evt-1',referredUserId:'user-2',confirmed:true,usdCents:999,asset:'USDT',network:'TRON'});
  assert.deepEqual(result,{qualified:false,reason:'deposit_not_eligible'});
});

test('unconfirmed deposit cannot qualify even above $10',async()=>{
  const pool=mockPool(async()=>{throw new Error('Database should not be called');});
  const service=createReferralService({pool});
  const result=await service.recordQualifyingDeposit({eventId:'evt-2',referredUserId:'user-2',confirmed:false,usdCents:1500,asset:'USDT',network:'TRON'});
  assert.deepEqual(result,{qualified:false,reason:'deposit_not_eligible'});
});
