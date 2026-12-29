'use strict';

const crypto=require('node:crypto');

function required(name) {
  const value=String(process.env[name]||'').trim();
  if(!value) throw new Error('Missing required environment variable: '+name);
  return value;
}
function cents(value) {
  const text=String(value);
  if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text)) throw new Error('Unexpected wallet balance format.');
  const [whole,fraction='']=text.split('.');
  return BigInt(whole)*100n+BigInt((fraction+'00').slice(0,2));
}
async function jsonRequest(url,options={}) {
  const response=await fetch(url,options);
  const body=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error('Request failed ('+response.status+'): '+String(body.error||body.msg||body.message||'No details'));
  return body;
}
async function signIn(base,key,email,password) {
  const data=await jsonRequest(base+'/auth/v1/token?grant_type=password',{
    method:'POST',
    headers:{apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify({email,password})
  });
  if(!data.access_token) throw new Error('Supabase sign-in did not return an access token.');
  return data.access_token;
}
async function api(base,token,path,options={}) {
  return jsonRequest(base+path,{
    ...options,
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(options.headers||{})}
  });
}
async function main() {
  const supabase=required('SUPABASE_URL').replace(/\/+$/,'');
  const anonKey=required('SUPABASE_ANON_KEY');
  const apiBase=required('COINNOVA_DNV_API_URL').replace(/\/+$/,'');
  const emailA=required('COINNOVA_E2E_MEMBER_A_EMAIL');
  const passwordA=required('COINNOVA_E2E_MEMBER_A_PASSWORD');
  const emailB=required('COINNOVA_E2E_MEMBER_B_EMAIL');
  const passwordB=required('COINNOVA_E2E_MEMBER_B_PASSWORD');
  for(const [name,url] of [['SUPABASE_URL',supabase],['COINNOVA_DNV_API_URL',apiBase]]) {
    if(new URL(url).protocol!=='https:') throw new Error(name+' must use HTTPS.');
  }
  const [tokenA,tokenB]=await Promise.all([
    signIn(supabase,anonKey,emailA,passwordA),
    signIn(supabase,anonKey,emailB,passwordB)
  ]);
  const [aBefore,bBefore]=await Promise.all([
    api(apiBase,tokenA,'/api/dummy-wallet'),
    api(apiBase,tokenB,'/api/dummy-wallet')
  ]);
  const walletA=aBefore.wallet,walletB=bBefore.wallet;
  if(!walletA||!walletB||!walletA.walletId||!walletB.walletId) throw new Error('One of the test accounts has no wallet.');
  if(walletA.walletId===walletB.walletId) throw new Error('The two test accounts resolved to the same wallet.');
  const amountMinor=1n;
  if(cents(walletA.balance)<amountMinor) throw new Error('Member A has insufficient DNV balance for the 0.01 test transfer.');
  const key=crypto.randomUUID();
  await api(apiBase,tokenA,'/api/dummy-wallet/transfers',{
    method:'POST',
    headers:{'Idempotency-Key':key},
    body:JSON.stringify({toWalletId:walletB.walletId,amount:'0.01',network:'DEMO-TRC20'})
  });
  const [aAfter,bAfter,historyB]=await Promise.all([
    api(apiBase,tokenA,'/api/dummy-wallet'),
    api(apiBase,tokenB,'/api/dummy-wallet'),
    api(apiBase,tokenB,'/api/dummy-wallet/history?limit=50')
  ]);
  const deltaA=cents(walletA.balance)-cents(aAfter.wallet.balance);
  const deltaB=cents(bAfter.wallet.balance)-cents(walletB.balance);
  if(deltaA!==amountMinor||deltaB!==amountMinor) {
    throw new Error('Balance verification failed. Expected sender -0.01 and recipient +0.01; observed '+deltaA+' and '+deltaB+' cents.');
  }
  const found=(historyB.transactions||[]).some(tx=>
    tx.transaction_type==='member_transfer'&&
    tx.sender_wallet_id===walletA.walletId&&
    tx.receiver_wallet_id===walletB.walletId&&
    cents(tx.amount)===amountMinor&&
    tx.network_label==='DEMO-TRC20'
  );
  if(!found) throw new Error('Recipient transaction history did not contain the expected DNV transfer.');
  process.stdout.write([
    'PASS: two distinct Supabase members authenticated.',
    'PASS: member A sent 0.01 DNV-TRC20 to member B.',
    'PASS: sender balance decreased by exactly 0.01.',
    'PASS: recipient balance increased by exactly 0.01.',
    'PASS: recipient history contains the matching ledger entry.',
    'Member A wallet: '+walletA.walletId+' | balance: '+aAfter.wallet.balance,
    'Member B wallet: '+walletB.walletId+' | balance: '+bAfter.wallet.balance,
    'No public blockchain transaction was created.'
  ].join('\n')+'\n');
}
main().catch(error=>{
  process.stderr.write('CoinNova two-member DNV E2E FAILED: '+error.message+'\n');
  process.exitCode=1;
});
