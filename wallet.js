import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";
import * as btc from "https://cdn.jsdelivr.net/npm/@scure/btc-signer@2.5.0/+esm";
import { HDKey } from "https://cdn.jsdelivr.net/npm/@scure/bip32@1.6.2/+esm";
import { mnemonicToSeed } from "https://cdn.jsdelivr.net/npm/@scure/bip39@1.5.4/+esm";
import { bech32, base58 } from "https://cdn.jsdelivr.net/npm/@scure/base@1.1.7/+esm";
import { sha256 } from "https://cdn.jsdelivr.net/npm/@noble/hashes@1.5.0/sha256/+esm";
import { ripemd160 } from "https://cdn.jsdelivr.net/npm/@noble/hashes@1.5.0/ripemd160/+esm";
import { keccak_256 } from "https://cdn.jsdelivr.net/npm/@noble/hashes@1.5.0/sha3/+esm";
import { secp256k1 } from "https://cdn.jsdelivr.net/npm/@noble/curves@1.7.0/secp256k1/+esm";

const STORE_KEY = "coinnova.encryptedWallet.v1";
const BTC_SIGNET_NETWORK = { bech32:"tb", pubKeyHash:0x6f, scriptHash:0xc4, wif:0xef };
const parseDecimalUnits = (...args) => window.coinNovaParseDecimalUnits(...args);
const NETWORKS = {
  sepolia: { label:"Ethereum Sepolia", symbol:"ETH", chainId:11155111, rpc:"https://ethereum-sepolia-rpc.publicnode.com", explorer:"https://sepolia.etherscan.io" },
  bnb: { label:"BNB Smart Chain Testnet", symbol:"tBNB", chainId:97, rpc:"https://bsc-testnet-rpc.publicnode.com", explorer:"https://testnet.bscscan.com" }
};
let activeWallet = null;
let pendingPhrase = null;
const $ = id => document.getElementById(id);
const status = (message, bad=false) => { $("status").textContent=message; $("status").className=bad?"bad":""; };
const show = (id, yes=true) => $(id).classList.toggle("hidden",!yes);
const stored = () => { try { return localStorage.getItem(STORE_KEY); } catch { return null; } };
const saveEncrypted = value => { try { localStorage.setItem(STORE_KEY,value); return true; } catch { throw new Error("Browser storage is unavailable. Enable local storage and try again."); } };
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("");
const concat = (...arrays) => { const out=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let at=0;for(const a of arrays){out.set(a,at);at+=a.length;}return out; };
function convertBits(data, from, to, pad=true) {
  let acc=0,bits=0;const out=[];const maxv=(1<<to)-1;
  for(const value of data){if(value<0||(value>>from)!==0)throw new Error("Invalid address data.");acc=(acc<<from)|value;bits+=from;while(bits>=to){bits-=to;out.push((acc>>bits)&maxv);}}
  if(pad){if(bits)out.push((acc<<(to-bits))&maxv);}
  else if(bits>=from||((acc<<(to-bits))&maxv))throw new Error("Invalid address padding.");
  return out;
}
function bitcoinSignetAddress(publicKey) {
  const keyHash=ripemd160(sha256(publicKey));
  return bech32.encode("tb",[0,...convertBits(keyHash,8,5)]);
}
function tronNileAddress(publicKey) {
  const uncompressed=secp256k1.ProjectivePoint.fromHex(publicKey).toRawBytes(false);
  const account=keccak_256(uncompressed.slice(1)).slice(-20);
  const payload=concat(Uint8Array.of(0x41),account);
  const checksum=sha256(sha256(payload)).slice(0,4);
  return base58.encode(concat(payload,checksum));
}
async function derivePublicTestnetAddresses(phrase) {
  const seed=await mnemonicToSeed(phrase);
  const root=HDKey.fromMasterSeed(seed);
  const btc=root.derive("m/84'/1'/0'/0/0");
  const tron=root.derive("m/44'/195'/0'/0/0");
  if(!btc.publicKey||!tron.publicKey)throw new Error("Could not derive chain addresses.");
  return {
    bitcoin:bitcoinSignetAddress(btc.publicKey),
    tron:tronNileAddress(tron.publicKey)
  };
}
function showUnlockIfStored(){
  if(stored()){ show("createPanel",false);show("importPanel",false);show("unlockPanel",true);status("Encrypted wallet found on this device."); }
}
$("showCreate").onclick=()=>{show("createPanel");show("importPanel",false);show("unlockPanel",false);status("");};
$("showImport").onclick=()=>{show("importPanel");show("createPanel",false);show("unlockPanel",false);status("");};
$("generate").onclick=()=>{
  const password=$("newPassword").value;
  if(password.length<10){status("Please use a password with at least 10 characters.",true);return;}
  const wallet=ethers.Wallet.createRandom();
  pendingPhrase=wallet.mnemonic.phrase;
  $("phrase").textContent=pendingPhrase;
  show("phrasePanel");
  status("Recovery phrase generated. Save it offline before continuing.");
};
$("savedPhrase").onchange=()=>{$("finishCreate").disabled=!$("savedPhrase").checked;};
$("finishCreate").onclick=async()=>{
  try{
    const password=$("newPassword").value;
    if(!pendingPhrase||password.length<10)throw new Error("Generate a phrase and enter a strong password.");
    status("Encrypting wallet… this may take a little while.");
    const wallet=ethers.Wallet.fromPhrase(pendingPhrase);
    const json=await wallet.encrypt(password);
    saveEncrypted(json); pendingPhrase=null; $("newPassword").value="";
    status("Wallet encrypted and saved on this device."); await unlockWith(password);
  }catch(e){status(e.message||"Could not create wallet.",true);}
};
$("doImport").onclick=async()=>{
  try{
    const phrase=$("importPhrase").value.trim().toLowerCase().replace(/\s+/g," ");
    const password=$("importPassword").value;
    if(password.length<10)throw new Error("Password must be at least 10 characters.");
    if(!ethers.Mnemonic.isValidMnemonic(phrase))throw new Error("That recovery phrase is not valid.");
    status("Encrypting imported wallet…");
    const wallet=ethers.Wallet.fromPhrase(phrase);
    saveEncrypted(await wallet.encrypt(password));
    $("importPhrase").value="";$("importPassword").value="";
    status("Wallet imported and encrypted.");await unlockWith(password);
  }catch(e){status(e.message||"Import failed.",true);}
};
async function unlockWith(password){
  const json=stored(); if(!json)throw new Error("No saved wallet found.");
  const wallet=await ethers.Wallet.fromEncryptedJson(json,password);
  activeWallet=wallet;
  show("setup",false);show("homePanel",true);show("appNav",true);show("wallet",false);show("marketPanel",false);show("tradePanel",false);show("futuresPanel",false);show("assetsPanel",false);show("profilePanel",false);
  $("homeAddress").textContent=wallet.address;
  $("homeNetwork").textContent=currentNetwork().label;
  $("address").textContent=wallet.address;
  $("receiveAddress").textContent=wallet.address;
  try{
    const chains=await derivePublicTestnetAddresses(wallet.mnemonic.phrase);
    $("btcAddress").textContent=chains.bitcoin;
    $("tronAddress").textContent=chains.tron;
    show("multichainAddresses",true);
  }catch(e){
    $("btcAddress").textContent="Unavailable";
    $("tronAddress").textContent="Unavailable";
    status("EVM wallet unlocked, but testnet address derivation failed. Check the connection and reload.",true);
  }
  await refreshBalance();
  await refreshMultiChain();
}
$("unlock").onclick=async()=>{
  try{status("Unlocking…");await unlockWith($("unlockPassword").value);$("unlockPassword").value="";status("Wallet unlocked.");}
  catch(e){status("Could not unlock. Check your password and try again.",true);}
};
$("forget").onclick=()=>{
  if(!confirm("Remove the encrypted wallet from this browser? Make sure you have your recovery phrase. This cannot be undone."))return;
  localStorage.removeItem(STORE_KEY);activeWallet=null;
  show("unlockPanel",false);show("createPanel",false);show("importPanel",false);status("Encrypted wallet removed from this browser.");
};

function formatSats(value){return (Number(value)/100000000).toFixed(8)+" BTC";}
function renderHistory(target, rows, chain){
  const node=$(target); node.replaceChildren();
  if(!rows.length){node.textContent="No transactions found.";return;}
  for(const row of rows.slice(0,8)){
    const item=document.createElement("div");
    item.className="history-item";
    const title=document.createElement("strong");
    const detail=document.createElement("span");
    if(chain==="btc"){
      title.textContent=(row.status?.confirmed?"Confirmed":"Unconfirmed")+" · "+new Date((row.status?.block_time||Date.now()/1000)*1000).toLocaleString();
      detail.textContent=row.txid;
    }else{
      const contract=row.raw_data?.contract?.[0]?.type||"Transaction";
      title.textContent=contract+" · "+(row.block_timestamp?new Date(row.block_timestamp).toLocaleString():"Pending / unknown time");
      detail.textContent=row.txID||"Transaction ID unavailable";
    }
    item.append(title,detail);node.append(item);
  }
}
function signetP2wpkhOutputScript(address) {
  const decoded=bech32.decode(address);
  if(decoded.prefix!=="tb")throw new Error("Recipient must be a Bitcoin Signet address.");
  const program=Uint8Array.from(convertBits(decoded.words.slice(1),5,8,false));
  if(decoded.words[0]!==0||program.length!==20)throw new Error("Only standard Signet P2WPKH recipient addresses are supported.");
  return concat(Uint8Array.of(0x00,0x14),program);
}
async function sendBitcoinSignet(){
  let seed=null;
  let signingKey=null;
  try{
    if(!activeWallet)throw new Error("Unlock your wallet first.");
    const to=$("btcSendTo").value.trim();
    const amountText=$("btcSendAmount").value.trim();
    const feeRate=Number($("btcFeeRate").value);
    if(!to||!/^tb1q[0-9a-z]{38,60}$/.test(to))throw new Error("Enter a valid Bitcoin Signet P2WPKH address (tb1q…).");
    const recipientScript=signetP2wpkhOutputScript(to);
    const amountSats=parseDecimalUnits(amountText,8);
    if(typeof amountSats!=="bigint"||amountSats<=0n)throw new Error("Enter a positive BTC amount with at most 8 decimal places.");
    if(!Number.isSafeInteger(feeRate)||feeRate<1||feeRate>100)throw new Error("Fee rate must be 1–100 sat/vB.");
    status("Checking Bitcoin Signet address and confirmed UTXOs…");
    seed=await mnemonicToSeed(activeWallet.mnemonic.phrase);
    const root=HDKey.fromMasterSeed(seed);
    seed.fill(0);seed=null;
    const child=root.derive("m/84'/1'/0'/0/0");
    root.privateKey?.fill(0);
    signingKey=child.privateKey;
    if(!signingKey||bitcoinSignetAddress(child.publicKey)!==$("btcAddress").textContent)throw new Error("Derived Bitcoin key does not match this wallet's displayed Signet address.");
    const spend=btc.p2wpkh(child.publicKey,BTC_SIGNET_NETWORK);
    if(spend.address!==$("btcAddress").textContent)throw new Error("Bitcoin signer network/address mismatch.");
    const base="https://mempool.space/signet/api";
    const utxos=await fetch(base+"/address/"+encodeURIComponent(spend.address)+"/utxo").then(r=>{if(!r.ok)throw new Error("Signet UTXO service unavailable ("+r.status+").");return r.json();});
    // One extra sat/vB is reserved above the user's target to absorb conservative
    // P2WPKH witness-size variance; no undocumented transaction vsize API is used.
    const selected=window.coinNovaBitcoinGuards.selectConfirmedUtxos(utxos,amountSats,feeRate+1);
    const expectedScript=hex(spend.script);
    for(const input of selected.inputs){
      const previous=await fetch(base+"/tx/"+input.txid).then(r=>{if(!r.ok)throw new Error("Could not verify a previous Bitcoin output.");return r.json();});
      const output=previous.vout?.[input.vout];
      if(!output||output.scriptpubkey!==expectedScript||BigInt(output.value)!==input.value)throw new Error("A selected UTXO did not match this wallet's exact locking script and value.");
    }
    const tx=new btc.Transaction();
    for(const input of selected.inputs){
      tx.addInput({ ...spend, txid:input.txid, index:input.vout,
        witnessUtxo:{script:spend.script,amount:input.value} });
    }
    tx.addOutputAddress(to,amountSats);
    if(selected.hasChange)tx.addOutputAddress(spend.address,selected.changeSats);
    tx.sign(signingKey);
    tx.finalize();
    if(tx.outputsLength!==(selected.hasChange?2:1))throw new Error("Signed transaction contains an unexpected number of outputs. Nothing was broadcast.");
    const recipientOutput=tx.getOutput(0);
    if(!recipientOutput||hex(recipientOutput.script)!==hex(recipientScript)||recipientOutput.amount!==amountSats)throw new Error("Signed recipient output did not match the reviewed address and amount.");
    if(selected.hasChange){
      const changeOutput=tx.getOutput(1);
      if(!changeOutput||hex(changeOutput.script)!==expectedScript||changeOutput.amount!==selected.changeSats)throw new Error("Signed change output did not match this wallet and preflight amount.");
    }
    const minimumFee=BigInt(feeRate)*selected.estimatedVbytes;
    if(typeof tx.fee!=="bigint"||tx.fee!==selected.feeSats||tx.fee<minimumFee)throw new Error("Final transaction fee did not match the safe preflight calculation. Nothing was broadcast.");
    const feeText=tx.fee.toString()+" sats (target at least "+feeRate+" sat/vB; conservative size estimate "+selected.estimatedVbytes+" vB)";
    if(!confirm("REVIEW BITCOIN SIGNET TEST TRANSFER\n\nNetwork: Bitcoin Signet (testnet only)\nFrom: "+spend.address+"\nTo: "+to+"\nAmount: "+amountText+" BTC\nNetwork fee: "+feeText+"\nChange: "+selected.changeSats+" sats\n\nOnly continue if every detail is correct. Blockchain transfers cannot be reversed."))return;
    status("Broadcasting signed Bitcoin Signet transaction…");
    const response=await fetch(base+"/tx",{method:"POST",headers:{"Content-Type":"text/plain"},body:tx.hex});
    const returnedTxid=(await response.text()).trim();
    if(!response.ok)throw new Error("Signet broadcast failed ("+response.status+"): "+returnedTxid.slice(0,180));
    if(returnedTxid!==tx.id)throw new Error("Explorer returned an unexpected transaction ID. Check the transaction before retrying: "+tx.id);
    $("btcSendTo").value="";$("btcSendAmount").value="";
    status("Bitcoin Signet transaction broadcast: "+tx.id+". Confirmation is still pending; check the BTC activity panel before any retry.");
    await refreshMultiChain();
  }catch(e){status(e.message||"Bitcoin Signet transfer failed.",true);}
  finally{seed?.fill(0);signingKey?.fill(0);}
}
$("sendBtc").onclick=sendBitcoinSignet;


$("sendTron").onclick=async()=>{
  let broadcastTxID=null;
  let seed=null;
  let signingKey=null;
  try{
    if(!activeWallet)throw new Error("Unlock your wallet first.");
    status("Loading TRON signing module…");
    const { TronWeb } = await import("https://cdn.jsdelivr.net/npm/tronweb@6.0.4/+esm");
    const to=$("tronSendTo").value.trim();
    const amountText=$("tronSendAmount").value.trim();
    const from=$("tronAddress").textContent.trim();
    if(!window.coinNovaTronGuards?.isBase58TronAddress(from)||!TronWeb.isAddress(to))throw new Error("Enter a valid TRON Base58Check recipient address.");
    const amountSun=window.coinNovaTronGuards.parseTrxSun(amountText);
    if(amountSun>BigInt(Number.MAX_SAFE_INTEGER))throw new Error("Amount is too large for the TRON node API.");
    seed=await mnemonicToSeed(activeWallet.mnemonic.phrase);
    const root=HDKey.fromMasterSeed(seed);
    seed.fill(0);seed=null;
    const child=root.derive("m/44'/195'/0'/0/0");
    root.privateKey?.fill(0);
    signingKey=child.privateKey;
    if(!signingKey||tronNileAddress(child.publicKey)!==from)throw new Error("Derived TRON key does not match the wallet address.");
    const base="https://nile.trongrid.io";
    const post=async(path,body)=>{
      const response=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error("TRON Nile request failed ("+response.status+"): "+(data.Error||data.message||"node unavailable"));
      return data;
    };
    status("Checking TRON Nile balance and bandwidth resources…");
    const [account,recipientAccount,resources,parameters]=await Promise.all([
      post("/wallet/getaccount",{address:from,visible:true}),
      post("/wallet/getaccount",{address:to,visible:true}),
      post("/wallet/getaccountresource",{address:from,visible:true}),
      post("/wallet/getchainparameters",{})
    ]);
    if(!account.address)throw new Error("Sender account is not active on TRON Nile. Fund it with testnet TRX first.");
    const tronInteger=window.coinNovaTronGuards.parseSafeTronNodeInteger;
    const balance=BigInt(tronInteger(account.balance??0,"TRON sender balance"));
    if(!recipientAccount.address)throw new Error("Recipient account is not activated on TRON Nile. Activate it first to avoid an unpriced account-creation fee.");
    if(balance<amountSun)throw new Error("Insufficient TRX balance for this amount.");
    const feeParameter=tronInteger(parameters.chainParameter?.find(p=>p.key==="getTransactionFee")?.value,"TRON bandwidth fee parameter");
    const freeRemaining=Math.max(0,tronInteger(resources.freeNetLimit??0,"TRON free bandwidth limit")-tronInteger(resources.freeNetUsed??0,"TRON free bandwidth used"));
    const stakedRemaining=Math.max(0,tronInteger(resources.NetLimit??0,"TRON staked bandwidth limit")-tronInteger(resources.NetUsed??0,"TRON staked bandwidth used"));
    const unsigned=await post("/wallet/createtransaction",{owner_address:from,to_address:to,amount:Number(amountSun),visible:true});
    const expected={from,to,amountSun,nowMs:Date.now()};
    const checked=window.coinNovaTronGuards.validateTronUnsignedTransfer(unsigned,expected);
    // Bind later solidified confirmation to this exact transaction, not merely
    // another transfer with the same sender, recipient, and amount.
    expected.txID=checked.txID;
    if(typeof unsigned.raw_data_hex!=="string"||! /^(?:[0-9a-f]{2})+$/i.test(unsigned.raw_data_hex))throw new Error("TRON node omitted valid transaction bytes.");
    const computedTxID=hex(sha256(Uint8Array.from(unsigned.raw_data_hex.match(/.{2}/g),b=>parseInt(b,16))));
    if(computedTxID.toLowerCase()!==checked.txID)throw new Error("Transaction ID does not match the unsigned transaction bytes.");
    const estimatedBytes=Math.ceil(unsigned.raw_data_hex.length/2)+100;
    const bandwidthShortfall=Math.max(0,estimatedBytes-freeRemaining-stakedRemaining);
    const feeReserve=BigInt(bandwidthShortfall)*BigInt(feeParameter);
    if(balance<amountSun+feeReserve)throw new Error("Insufficient TRX for amount plus estimated bandwidth fee. Need at least "+ethers.formatUnits(amountSun+feeReserve,6)+" TRX.");
    const feeText=ethers.formatUnits(feeReserve,6)+" TRX reserved (conservative bandwidth estimate)";
    if(!confirm("REVIEW TRON NILE TEST TRANSFER\n\nNetwork: TRON Nile (testnet only)\nFrom: "+from+"\nTo: "+to+"\nAmount: "+amountText+" TRX\nEstimated bandwidth fee reserve: "+feeText+"\n\nOnly continue if every detail is correct. Blockchain transfers cannot be reversed."))return;
    status("Signing TRON transaction locally on this device…");
    const tronWeb=new TronWeb({fullHost:base});
    const signed=await tronWeb.trx.sign(unsigned,hex(signingKey));
    if(!Array.isArray(signed.signature)||signed.signature.length!==1)throw new Error("Local signing did not produce exactly one signature.");
    if(signed.txID!==checked.txID)throw new Error("Signed transaction ID changed. Nothing was broadcast.");
    status("Broadcasting signed TRON Nile transaction…");
    // Set the known txID before network I/O: a timeout may occur after the node accepts it.
    broadcastTxID=checked.txID;
    const broadcast=await post("/wallet/broadcasttransaction",signed);
    const accepted=window.coinNovaTronGuards.validateTronBroadcastResponse(broadcast);
    if(accepted.txID!==checked.txID)throw new Error("Broadcast returned a different transaction ID. Check the original transaction before retrying.");
    broadcastTxID=accepted.txID;
    $("tronSendTo").value="";$("tronSendAmount").value="";
    status("TRON Nile transaction accepted: "+broadcastTxID+". Waiting for solidified confirmation…");
    for(let attempt=0;attempt<12;attempt++){
      await new Promise(resolve=>setTimeout(resolve,5000));
      const solid=await post("/walletsolidity/gettransactionbyid",{value:broadcastTxID});
      if(solid&&solid.txID){
        window.coinNovaTronGuards.validateTronSolidifiedTransfer(solid,expected);
        status("TRON Nile transfer solidified successfully: "+broadcastTxID);
        await refreshMultiChain();
        return;
      }
    }
    status("TRON Nile transaction was broadcast but is not yet confirmed. TXID: "+broadcastTxID+". Do not send it again; refresh/check this same TXID.",true);
    await refreshMultiChain();
  }catch(e){
    if(broadcastTxID)status("Broadcast outcome needs checking. Do not retry until TXID "+broadcastTxID+" is checked. "+(e.message||"Unknown error"),true);
    else status(e.message||"TRON Nile transfer failed. Nothing was broadcast.",true);
  }finally{
    seed?.fill(0);
    signingKey?.fill(0);
  }
};


async function refreshMultiChain(){
  if(!activeWallet)return;
  const btcAddress=$("btcAddress").textContent;
  const tronAddress=$("tronAddress").textContent;
  $("btcBalance").textContent="Loading…";$("tronBalance").textContent="Loading…";
  $("btcHistory").textContent="Loading transaction history…";$("tronHistory").textContent="Loading transaction history…";
  const btcTask=(async()=>{
    const base="https://mempool.space/signet/api";
    const [info,txs]=await Promise.all([
      fetch(base+"/address/"+encodeURIComponent(btcAddress)).then(r=>{if(!r.ok)throw new Error("Bitcoin Signet explorer unavailable ("+r.status+").");return r.json();}),
      fetch(base+"/address/"+encodeURIComponent(btcAddress)+"/txs").then(r=>{if(!r.ok)throw new Error("Bitcoin history unavailable ("+r.status+").");return r.json();})
    ]);
    const confirmed=info.chain_stats.funded_txo_sum-info.chain_stats.spent_txo_sum;
    const pending=info.mempool_stats.funded_txo_sum-info.mempool_stats.spent_txo_sum;
    $("btcBalance").textContent=formatSats(confirmed+pending);$("homeBtcBalance").textContent=formatSats(confirmed+pending);syncAssetSummary();
    renderHistory("btcHistory",txs,"btc");
  })().catch(e=>{$("btcBalance").textContent="Unavailable";$("homeBtcBalance").textContent="Unavailable";$("btcHistory").textContent=e.message;});
  const tronTask=(async()=>{
    const base="https://nile.trongrid.io";
    const account=await fetch(base+"/wallet/getaccount",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({address:tronAddress,visible:true})}).then(r=>{if(!r.ok)throw new Error("TRON Nile node unavailable ("+r.status+").");return r.json();});
    const tronBalanceSun=BigInt(window.coinNovaTronGuards.parseSafeTronNodeInteger(account.balance??0,"TRON account balance"));
    $("tronBalance").textContent=ethers.formatUnits(tronBalanceSun,6)+" TRX";$("homeTronBalance").textContent=$("tronBalance").textContent;syncAssetSummary();
    const history=await fetch(base+"/v1/accounts/"+encodeURIComponent(tronAddress)+"/transactions?limit=8&order_by=block_timestamp,desc").then(r=>{if(!r.ok)throw new Error("TRON history unavailable ("+r.status+").");return r.json();});
    renderHistory("tronHistory",history.data||[],"tron");
  })().catch(e=>{$("tronBalance").textContent="Unavailable";$("homeTronBalance").textContent="Unavailable";$("tronHistory").textContent=e.message;});
  await Promise.all([btcTask,tronTask]);
}
$("refreshMulti").onclick=refreshMultiChain;

function currentNetwork(){return NETWORKS[$("network").value];}
async function provider(){const n=currentNetwork();return new ethers.JsonRpcProvider(n.rpc,n.chainId,{staticNetwork:true});}
async function refreshBalance(){
  if(!activeWallet)return;
  const n=currentNetwork();$("networkTag").textContent=n.label;$("assetName").textContent=n.symbol;
  $("balance").textContent="Loading…";
  try{const p=await provider();const b=await p.getBalance(activeWallet.address);$("balance").textContent=Number(ethers.formatEther(b)).toFixed(6)+" "+n.symbol;$("homeEvmBalance").textContent=$("balance").textContent;$("homeEvmAsset").textContent=n.symbol;$("homeNetwork").textContent=n.label;$("homeEvmNetwork").textContent=n.label;syncAssetSummary();}
  catch(e){$("balance").textContent="Unavailable";$("homeEvmBalance").textContent="Unavailable";status("Could not reach the testnet RPC. Try refreshing.",true);}
}
$("network").onchange=refreshBalance;
$("refresh").onclick=refreshBalance;
$("copyAddress").onclick=$("copyReceive").onclick=async()=>{
  try{await navigator.clipboard.writeText(activeWallet.address);status("Address copied.");}
  catch{status("Copy failed. Select and copy the address manually.",true);}
};
$("copyBtc").onclick=async()=>{try{await navigator.clipboard.writeText($("btcAddress").textContent);status("Bitcoin Signet address copied.");}catch{status("Copy failed. Select the address manually.",true);}};
$("copyTron").onclick=async()=>{try{await navigator.clipboard.writeText($("tronAddress").textContent);status("Tron Nile address copied.");}catch{status("Copy failed. Select the address manually.",true);}};
function setScreen(name){
  const screens=["homePanel","marketPanel","tradePanel","futuresPanel","assetsPanel","profilePanel","wallet"];
  screens.forEach(id=>show(id,id===name));
  ["navHome","navMarket","navTrade","navFutures","navAssets"].forEach(id=>$(id).classList.toggle("nav-active",id==="nav"+name.replace("Panel","").replace(/^./,c=>c.toUpperCase())));
  if(name==="assetsPanel") syncAssetSummary();
}
function syncAssetSummary(){
  $("assetsEvmBalance").textContent=$("homeEvmBalance").textContent;
  $("assetsNetwork").textContent=$("homeNetwork").textContent;
  $("assetsBtcBalance").textContent=$("homeBtcBalance").textContent;
  $("assetsTronBalance").textContent=$("homeTronBalance").textContent;
  $("assetsEvmSymbol").textContent=$("homeEvmAsset").textContent;
  $("assetsEvmAmount").textContent=$("homeEvmBalance").textContent;
}
function returnHome(){setScreen("homePanel");}
function openWallet(){setScreen("assetsPanel");}
$("navHome").onclick=returnHome;
$("navMarket").onclick=()=>setScreen("marketPanel");
$("navTrade").onclick=()=>setScreen("tradePanel");
$("navFutures").onclick=()=>setScreen("futuresPanel");
$("navAssets").onclick=()=>setScreen("assetsPanel");
$("profileOpen").onclick=()=>setScreen("profilePanel");
$("navSignOut").onclick=()=>$("lock").click();
$("homeReceive").onclick=$("assetsReceive").onclick=()=>{openWallet();$("receiveAddress").scrollIntoView({behavior:"smooth",block:"center"});};
$("homeReceiveQuick").onclick=()=>{openWallet();$("receiveAddress").scrollIntoView({behavior:"smooth",block:"center"});};
$("homeMore").onclick=()=>setScreen("profilePanel");
$("homeSend").onclick=$("assetsSend").onclick=()=>{show("wallet",true);show("homePanel",false);$("to").focus();};
$("homeRefresh").onclick=async()=>{await refreshBalance();await refreshMultiChain();syncAssetSummary();};
$("headerHelp").onclick=()=>setScreen("profilePanel");
$("headerAlerts").onclick=()=>status("No new CoinNova notifications.");
$("marketSearch").onchange=()=>setScreen("marketPanel");
$("lock").onclick=()=>{activeWallet=null;$("unlockPassword").value="";$("address").textContent="";$("receiveAddress").textContent="";show("wallet",false);show("homePanel",false);show("marketPanel",false);show("tradePanel",false);show("futuresPanel",false);show("assetsPanel",false);show("profilePanel",false);show("appNav",false);show("setup",true);showUnlockIfStored();status("Signed out. Your encrypted wallet remains saved on this device.");};
$("send").onclick=async()=>{
  try{
    if(!activeWallet)throw new Error("Unlock your wallet first.");
    const to=$("to").value.trim(), amount=$("amount").value.trim();
    if(!ethers.isAddress(to))throw new Error("Enter a valid EVM recipient address.");
    if(!amount||!Number.isFinite(Number(amount))||Number(amount)<=0)throw new Error("Enter a valid amount.");
    const n=currentNetwork();
    status("Checking network, balance and estimated fee…");
    const p=await provider();
    const actualNetwork=await p.getNetwork();
    if(Number(actualNetwork.chainId)!==n.chainId)throw new Error("RPC network mismatch. Transaction cancelled.");
    const value=parseDecimalUnits(amount,18);
    const balance=await p.getBalance(activeWallet.address);
    if(balance<value)throw new Error("Insufficient "+n.symbol+" balance for this amount.");
    const request={to,value};
    const [gasLimit,feeData]=await Promise.all([p.estimateGas({...request,from:activeWallet.address}),p.getFeeData()]);
    const feePerGas=feeData.maxFeePerGas??feeData.gasPrice;
    if(feePerGas==null)throw new Error("Could not estimate network fee. Try again later.");
    const estimatedFee=gasLimit*feePerGas;
    if(balance<value+estimatedFee)throw new Error("Insufficient balance for amount plus estimated network fee.");
    const feeText=ethers.formatEther(estimatedFee)+" "+n.symbol;
    if(!confirm("Review testnet transfer\n\nNetwork: "+n.label+" (chain ID "+n.chainId+")\nTo: "+to+"\nAmount: "+amount+" "+n.symbol+"\nEstimated network fee: "+feeText+"\n\nOnly continue if the network and address are correct. This transaction cannot be reversed."))return;
    status("Signing and submitting transaction…");
    const signer=new ethers.Wallet(activeWallet.privateKey,p);
    const tx=await signer.sendTransaction({...request,gasLimit}); 
    status("Transaction submitted: "+tx.hash);
    $("to").value="";$("amount").value="";
    await tx.wait();
    status("Transaction confirmed: "+tx.hash);
    await refreshBalance();
  }catch(e){status(e.shortMessage||e.message||"Transaction failed.",true);}
};

$("prepareRecovery").onclick=async()=>{
  const network=$("recoveryNetwork").value;
  const tx=$("recoveryTx").value.trim();
  const wrongAddress=$("recoveryWrongAddress").value.trim();
  const amount=$("recoveryAmount").value.trim();
  const returnAddress=$("recoveryReturnAddress").value.trim();
  const contact=$("recoveryContact").value.trim();
  const statusNode=$("recoveryStatus");
  if(!tx||!wrongAddress||!amount||!returnAddress){
    statusNode.textContent="Please fill in the transaction ID, recipient address, amount and return address.";
    return;
  }
  const request=[
    "CoinNova — Wrong Transfer Recovery Request",
    "Network / Coin: "+network,
    "Transaction ID: "+tx,
    "Mistaken recipient address: "+wrongAddress,
    "Amount / token: "+amount,
    "Requested return address: "+returnAddress,
    "Contact: "+(contact||"Not provided"),
    "",
    "I am requesting assistance contacting the recipient or relevant platform about a mistaken transfer. I understand that blockchain transfers are generally irreversible and recovery is not guaranteed."
  ].join("\n");
  $("recoveryRequestOutput").value=request;
  show("recoveryRequestOutput",true);
  try{
    await navigator.clipboard.writeText(request);
    statusNode.textContent="Request copied. Share it only with verified CoinNova support when an official support channel is published.";
  }catch{
    statusNode.textContent="Request prepared below. Select and copy it manually; no request has been sent.";
    $("recoveryRequestOutput").focus();
    $("recoveryRequestOutput").select();
  }
};
if(stored())showUnlockIfStored();
