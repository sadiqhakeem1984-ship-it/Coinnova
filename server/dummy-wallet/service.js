'use strict';
const crypto = require('node:crypto');

const MASTER_USER_ID = '__COINNOVA_DUMMY_MASTER__';
const MASTER_WALLET_ID = 'CN-DEMO-MASTER';
const WELCOME_BONUS_MINOR = 5000n;
const INITIAL_MASTER_MINOR = 25600000000n;
const NETWORKS = new Set(['DEMO-BTC','DEMO-ERC20','DEMO-TRC20','DEMO-BEP20']);

function parseUsdtAmount(value) {
  const text = String(value ?? '').trim();
  if (!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(text)) throw new Error('Enter a positive amount with at most 2 decimal places.');
  const [whole, fraction=''] = text.split('.');
  const minor = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0,2));
  if (minor <= 0n) throw new Error('Amount must be greater than zero.');
  return minor;
}
function formatUsdtAmount(minor) {
  const value = BigInt(minor);
  return (value / 100n).toString() + '.' + (value % 100n).toString().padStart(2,'0');
}
function validateNetwork(network) {
  if (!NETWORKS.has(network)) throw new Error('Choose a supported DEMO network.');
  return network;
}
function makeWalletId() { return 'CN-DEMO-' + crypto.randomBytes(6).toString('hex').toUpperCase(); }

function createDummyWalletService({ pool, isAdmin = async () => false }) {
  if (!pool || typeof pool.connect !== 'function') throw new Error('A PostgreSQL pool is required');
  async function transaction(work) {
    const client = await pool.connect();
    try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
    catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  async function getOrCreateWallet(userId) {
    if (!userId || userId === MASTER_USER_ID) throw new Error('Authenticated member required.');
    return transaction(async client => {
      const existing = await client.query('SELECT user_id,wallet_id,balance_minor,welcome_bonus_claimed FROM dummy_wallet_accounts WHERE user_id=$1 FOR UPDATE',[userId]);
      if (existing.rowCount) return publicAccount(existing.rows[0]);
      const master = await client.query("SELECT balance_minor FROM dummy_wallet_accounts WHERE user_id=$1 FOR UPDATE",[MASTER_USER_ID]);
      if (!master.rowCount || BigInt(master.rows[0].balance_minor) < WELCOME_BONUS_MINOR) throw new Error('Master demo supply is insufficient for the welcome bonus.');
      const walletId = makeWalletId();
      const created = await client.query(
        "INSERT INTO dummy_wallet_accounts(user_id,wallet_id,role,balance_minor,welcome_bonus_claimed) VALUES($1,$2,'member',0,FALSE) ON CONFLICT(user_id) DO NOTHING RETURNING user_id,wallet_id,balance_minor,welcome_bonus_claimed",
        [userId, walletId]
      );
      if (!created.rowCount) {
        const raced = await client.query('SELECT user_id,wallet_id,balance_minor,welcome_bonus_claimed FROM dummy_wallet_accounts WHERE user_id=$1 FOR UPDATE',[userId]);
        return publicAccount(raced.rows[0]);
      }
      await client.query('UPDATE dummy_wallet_accounts SET balance_minor=balance_minor-$2 WHERE user_id=$1',[MASTER_USER_ID,WELCOME_BONUS_MINOR.toString()]);
      await client.query('UPDATE dummy_wallet_accounts SET balance_minor=balance_minor+$2,welcome_bonus_claimed=TRUE WHERE user_id=$1',[userId,WELCOME_BONUS_MINOR.toString()]);
      await client.query(
        "INSERT INTO dummy_wallet_transactions(actor_user_id,idempotency_key,sender_user_id,receiver_user_id,amount_minor,transaction_type,network_label) VALUES($1,$2,$3,$4,$5,'welcome_bonus','DEMO-ERC20')",
        [userId,'welcome:'+userId,MASTER_USER_ID,userId,WELCOME_BONUS_MINOR.toString()]
      );
      await client.query("INSERT INTO dummy_wallet_audit_log(actor_user_id,action,details) VALUES($1,'welcome_bonus_credited',jsonb_build_object('amount','50.00','walletId',$2))",[userId,walletId]);
      return publicAccount({...created.rows[0],balance_minor:WELCOME_BONUS_MINOR.toString(),welcome_bonus_claimed:true});
    });
  }
  async function getWallet(userId) {
    if (!userId) throw new Error('Authenticated member required.');
    const result=await pool.query('SELECT user_id,wallet_id,balance_minor,welcome_bonus_claimed FROM dummy_wallet_accounts WHERE user_id=$1',[userId]);
    if (!result.rowCount) throw new Error('Dummy wallet not found.');
    return publicAccount(result.rows[0]);
  }
  async function transfer({ actorUserId, fromUserId=actorUserId, toWalletId, amount, network, idempotencyKey }) {
    if (!actorUserId || !fromUserId || !toWalletId || !idempotencyKey) throw new Error('Sender, recipient and request ID are required.');
    const amountMinor=parseUsdtAmount(amount), selectedNetwork=validateNetwork(network);
    if (idempotencyKey.length>128) throw new Error('Invalid request ID.');
    const admin=await isAdmin(actorUserId);
    if (fromUserId!==actorUserId && fromUserId!==MASTER_USER_ID) throw new Error('An administrator may distribute only from the master demo wallet.');
    if (fromUserId===MASTER_USER_ID && !admin) throw new Error('Master wallet access denied.');
    return transaction(async client=>{
      // Serialize retries for the same actor/request before checking the ledger.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))',[actorUserId,idempotencyKey]);
      const prior=await client.query('SELECT id,amount_minor,transaction_type FROM dummy_wallet_transactions WHERE actor_user_id=$1 AND idempotency_key=$2',[actorUserId,idempotencyKey]);
      if(prior.rowCount) return {duplicate:true,transactionId:prior.rows[0].id};
      const recipient=await client.query('SELECT user_id,wallet_id FROM dummy_wallet_accounts WHERE wallet_id=$1',[toWalletId.trim().toUpperCase()]);
      if(!recipient.rowCount) throw new Error('Recipient demo Wallet ID was not found.');
      const receiverId=recipient.rows[0].user_id;
      if(receiverId===fromUserId) throw new Error('You cannot send Dummy USDT to the same wallet.');
      // Lock sender and recipient together in deterministic database order.
      // This prevents opposite-direction transfers from deadlocking.
      const locked=await client.query(
        'SELECT user_id,wallet_id,role,balance_minor FROM dummy_wallet_accounts WHERE user_id = ANY($1::text[]) ORDER BY user_id FOR UPDATE',
        [[...new Set([fromUserId,receiverId])].sort()]
      );
      const accounts=new Map(locked.rows.map(row=>[row.user_id,row]));
      const sender=accounts.get(fromUserId), receiver=accounts.get(receiverId);
      if(!sender) throw new Error('Sender wallet not found.');
      if(!receiver) throw new Error('Recipient demo wallet not found.');
      if(sender.role==='master' && !admin) throw new Error('Master wallet access denied.');
      const balance=BigInt(sender.balance_minor);
      if(balance<amountMinor) throw new Error('Insufficient Dummy USDT balance.');
      await client.query('UPDATE dummy_wallet_accounts SET balance_minor=balance_minor-$2 WHERE user_id=$1',[fromUserId,amountMinor.toString()]);
      await client.query('UPDATE dummy_wallet_accounts SET balance_minor=balance_minor+$2 WHERE user_id=$1',[receiverId,amountMinor.toString()]);
      const type=sender.role==='master'?'admin_distribution':'member_transfer';
      const inserted=await client.query(
        'INSERT INTO dummy_wallet_transactions(actor_user_id,idempotency_key,sender_user_id,receiver_user_id,amount_minor,transaction_type,network_label) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        [actorUserId,idempotencyKey,fromUserId,receiverId,amountMinor.toString(),type,selectedNetwork]
      );
      await client.query('INSERT INTO dummy_wallet_audit_log(actor_user_id,action,details) VALUES($1,$2,jsonb_build_object(\'amount\',$3,\'network\',$4,\'transactionId\',$5))',
        [actorUserId,type,formatUsdtAmount(amountMinor),selectedNetwork,inserted.rows[0].id]);
      return {duplicate:false,transactionId:inserted.rows[0].id,amount:formatUsdtAmount(amountMinor),network:selectedNetwork};
    });
  }
  async function adminDistribute({ adminUserId, toWalletId, amount, network, idempotencyKey }) {
    if (!adminUserId || !(await isAdmin(adminUserId))) throw new Error('Admin authentication required.');
    return transfer({actorUserId:adminUserId,fromUserId:MASTER_USER_ID,toWalletId,amount,network,idempotencyKey});
  }
  async function getHistory(userId, limit=50) {
    if(!userId) throw new Error('Authenticated member required.');
    const safeLimit=Math.max(1,Math.min(100,Number.isInteger(limit)?limit:50));
    const result=await pool.query(
      'SELECT t.id,t.amount_minor,t.transaction_type,t.network_label,t.created_at,s.wallet_id AS sender_wallet_id,r.wallet_id AS receiver_wallet_id FROM dummy_wallet_transactions t LEFT JOIN dummy_wallet_accounts s ON s.user_id=t.sender_user_id JOIN dummy_wallet_accounts r ON r.user_id=t.receiver_user_id WHERE t.sender_user_id=$1 OR t.receiver_user_id=$1 ORDER BY t.created_at DESC LIMIT $2',
      [userId,safeLimit]
    );
    return result.rows.map(row=>({...row,amount:formatUsdtAmount(row.amount_minor),amount_minor:undefined}));
  }
  return {getOrCreateWallet,getWallet,transfer,adminDistribute,getHistory};
}
function publicAccount(row) {
  return {walletId:row.wallet_id,balance:formatUsdtAmount(row.balance_minor),welcomeBonusClaimed:Boolean(row.welcome_bonus_claimed),demo:true};
}
module.exports={createDummyWalletService,parseUsdtAmount,formatUsdtAmount,validateNetwork,MASTER_USER_ID,MASTER_WALLET_ID,WELCOME_BONUS_MINOR,INITIAL_MASTER_MINOR};
