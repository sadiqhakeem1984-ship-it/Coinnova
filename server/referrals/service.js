'use strict';
const crypto = require('node:crypto');
const MINIMUM_DEPOSIT_CENTS = 1000;

function createReferralService({ pool, isEligibleJurisdiction = async () => false }) {
  if (!pool) throw new Error('A PostgreSQL pool is required');
  async function tx(work) {
    const client = await pool.connect();
    try { await client.query('BEGIN'); const out = await work(client); await client.query('COMMIT'); return out; }
    catch (e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
  }
  async function getOrCreateCode(userId) {
    if (!userId) throw new Error('Authenticated user required');
    return tx(async c => {
      const old = await c.query('SELECT code FROM referral_codes WHERE user_id=$1', [userId]);
      if (old.rowCount) return old.rows[0].code;
      for (let i=0;i<5;i++) {
        const code=crypto.randomBytes(6).toString('hex').toUpperCase();
        try { await c.query('INSERT INTO referral_codes(user_id,code) VALUES($1,$2)',[userId,code]); return code; }
        catch(e) {
          if(e.code!=='23505') throw e;
          const raced=await c.query('SELECT code FROM referral_codes WHERE user_id=$1',[userId]);
          if(raced.rowCount) return raced.rows[0].code;
        }
      }
      throw new Error('Could not allocate a unique referral code');
    });
  }
  async function claimCode({ referredUserId, code, accountVerified, jurisdiction }) {
    if(!referredUserId || !code) throw new Error('User and referral code are required');
    if(!accountVerified) throw new Error('Account verification is required');
    if(!(await isEligibleJurisdiction(jurisdiction))) throw new Error('Programme unavailable in this jurisdiction');
    return tx(async c => {
      const owner=await c.query('SELECT user_id,code FROM referral_codes WHERE code=$1 FOR SHARE',[String(code).trim().toUpperCase()]);
      if(!owner.rowCount) throw new Error('Invalid referral code');
      if(owner.rows[0].user_id===referredUserId) throw new Error('Self-referrals are not allowed');
      const added=await c.query("INSERT INTO referral_claims(referred_user_id,referrer_user_id,referral_code) VALUES($1,$2,$3) ON CONFLICT(referred_user_id) DO NOTHING RETURNING id,status",[referredUserId,owner.rows[0].user_id,owner.rows[0].code]);
      if(!added.rowCount) throw new Error('Referral attribution already exists');
      await c.query("INSERT INTO referral_audit_log(referral_claim_id,action,metadata) VALUES($1,'referral_claimed',jsonb_build_object('code',$2))",[added.rows[0].id,owner.rows[0].code]);
      return added.rows[0];
    });
  }
  // Invoke only from a trusted internal processor after chain finality, asset/network
  // allowlisting and USD valuation have been independently verified.
  async function recordQualifyingDeposit({ eventId, referredUserId, confirmed, usdCents, asset, network }) {
    if(!eventId || !referredUserId) throw new Error('Deposit event identifiers required');
    if(!confirmed || !Number.isSafeInteger(usdCents) || usdCents<MINIMUM_DEPOSIT_CENTS) return {qualified:false,reason:'deposit_not_eligible'};
    if(!asset || !network) throw new Error('Verified asset and network required');
    return tx(async c => {
      const claim=await c.query('SELECT id,status FROM referral_claims WHERE referred_user_id=$1 FOR UPDATE',[referredUserId]);
      if(!claim.rowCount || claim.rows[0].status!=='awaiting_qualification') return {qualified:false,reason:'no_eligible_claim'};
      const updated=await c.query("UPDATE referral_claims SET status='pending_review',qualifying_deposit_event_id=$2,qualifying_deposit_usd_cents=$3,qualified_at=now() WHERE id=$1 AND status='awaiting_qualification' RETURNING id",[claim.rows[0].id,eventId,usdCents]);
      if(!updated.rowCount) return {qualified:false,reason:'already_processed'};
      await c.query("INSERT INTO referral_audit_log(referral_claim_id,action,metadata) VALUES($1,'qualifying_deposit_received',jsonb_build_object('eventId',$2,'usdCents',$3,'asset',$4,'network',$5))",[updated.rows[0].id,eventId,usdCents,asset,network]);
      return {qualified:true,claimId:updated.rows[0].id,status:'pending_review'};
    });
  }
  async function getSummary(userId) {
    if(!userId) throw new Error('Authenticated user required');
    const r=await pool.query('SELECT status,count(*)::int AS count FROM referral_claims WHERE referrer_user_id=$1 GROUP BY status',[userId]);
    return {intendedRewardUsd:'1.00',minimumFirstDepositUsd:'10.00',status:'not_payable_until_approved_and_funded',counts:Object.fromEntries(r.rows.map(x=>[x.status,x.count]))};
  }
  return {getOrCreateCode,claimCode,recordQualifyingDeposit,getSummary};
}
module.exports={createReferralService,MINIMUM_DEPOSIT_CENTS};
