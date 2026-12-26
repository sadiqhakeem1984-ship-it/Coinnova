import { ethers } from "https://cdn.jsdelivr.net/npm/ethers@6.13.5/+esm";

const STORE_KEY = "coinnova.encryptedWallet.v1";
const NETWORKS = {
  sepolia: { label:"Ethereum Sepolia", symbol:"ETH", chainId:11155111, rpc:"https://ethereum-sepolia-rpc.publicnode.com", explorer:"https://sepolia.etherscan.io" },
  bnb: { label:"BNB Smart Chain Testnet", symbol:"tBNB", chainId:97, rpc:"https://bsc-testnet-rpc.publicnode.com", explorer:"https://testnet.bscscan.com" }
};
let activeWallet = null;
let encryptedWallet = null;
let pendingPhrase = null;
const $ = id => document.getElementById(id);
const status = (message, bad=false) => { $("status").textContent=message; $("status").className=bad?"bad":""; };
const show = (id, yes=true) => $(id).classList.toggle("hidden",!yes);
const stored = () => { try { return localStorage.getItem(STORE_KEY); } catch { return null; } };
const saveEncrypted = value => { try { localStorage.setItem(STORE_KEY,value); return true; } catch { throw new Error("Browser storage is unavailable. Enable local storage and try again."); } };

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
  activeWallet=wallet; encryptedWallet=json;
  show("setup",false);show("wallet",true);
  $("address").textContent=wallet.address;
  $("receiveAddress").textContent=wallet.address;
  await refreshBalance();
}
$("unlock").onclick=async()=>{
  try{status("Unlocking…");await unlockWith($("unlockPassword").value);$("unlockPassword").value="";status("Wallet unlocked.");}
  catch(e){status("Could not unlock. Check your password and try again.",true);}
};
$("forget").onclick=()=>{
  if(!confirm("Remove the encrypted wallet from this browser? Make sure you have your recovery phrase. This cannot be undone."))return;
  localStorage.removeItem(STORE_KEY);activeWallet=null;encryptedWallet=null;
  show("unlockPanel",false);show("createPanel",false);show("importPanel",false);status("Encrypted wallet removed from this browser.");
};
function currentNetwork(){return NETWORKS[$("network").value];}
async function provider(){const n=currentNetwork();return new ethers.JsonRpcProvider(n.rpc,n.chainId,{staticNetwork:true});}
async function refreshBalance(){
  if(!activeWallet)return;
  const n=currentNetwork();$("networkTag").textContent=n.label;$("assetName").textContent=n.symbol;
  $("balance").textContent="Loading…";
  try{const p=await provider();const b=await p.getBalance(activeWallet.address);$("balance").textContent=Number(ethers.formatEther(b)).toFixed(6)+" "+n.symbol;}
  catch(e){$("balance").textContent="Unavailable";status("Could not reach the testnet RPC. Try refreshing.",true);}
}
$("network").onchange=refreshBalance;
$("refresh").onclick=refreshBalance;
$("copyAddress").onclick=$("copyReceive").onclick=async()=>{
  try{await navigator.clipboard.writeText(activeWallet.address);status("Address copied.");}
  catch{status("Copy failed. Select and copy the address manually.",true);}
};
$("lock").onclick=()=>{activeWallet=null;encryptedWallet=null;show("wallet",false);show("setup",true);showUnlockIfStored();status("Wallet locked.");};
$("send").onclick=async()=>{
  try{
    if(!activeWallet)throw new Error("Unlock your wallet first.");
    const to=$("to").value.trim(), amount=$("amount").value.trim();
    if(!ethers.isAddress(to))throw new Error("Enter a valid EVM recipient address.");
    if(!amount||!Number.isFinite(Number(amount))||Number(amount)<=0)throw new Error("Enter a valid amount.");
    const n=currentNetwork();
    if(!confirm("Send "+amount+" "+n.symbol+" on "+n.label+" to "+to+"? This testnet transaction cannot be reversed."))return;
    status("Preparing transaction…");
    const p=await provider();
    const signer=new ethers.Wallet(activeWallet.privateKey,p);
    const tx=await signer.sendTransaction({to,value:ethers.parseEther(amount)});
    status("Transaction submitted: "+tx.hash);
    $("to").value="";$("amount").value="";
    await tx.wait();
    status("Transaction confirmed: "+tx.hash);
    await refreshBalance();
  }catch(e){status(e.shortMessage||e.message||"Transaction failed.",true);}
};
if(stored())showUnlockIfStored();
