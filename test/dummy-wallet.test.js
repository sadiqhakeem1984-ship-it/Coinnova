'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parseUsdtAmount,formatUsdtAmount,validateNetwork,WELCOME_BONUS_MINOR,INITIAL_MASTER_MINOR}=require('../server/dummy-wallet/service');

test('new-member welcome bonus is exactly 50.00 dummy USDT',()=>{
  assert.equal(formatUsdtAmount(WELCOME_BONUS_MINOR),'50.00');
});
test('master wallet supply is exactly 256 million dummy USDT',()=>{
  assert.equal(formatUsdtAmount(INITIAL_MASTER_MINOR),'256000000.00');
});
test('amount parser uses exact cents without floating point rounding',()=>{
  assert.equal(parseUsdtAmount('0.01'),1n);
  assert.equal(parseUsdtAmount('25.5'),2550n);
  assert.equal(formatUsdtAmount(parseUsdtAmount('123456.78')),'123456.78');
});
test('amount parser rejects zero, negative, scientific notation and excess decimals',()=>{
  for(const value of ['0','-1','1e3','1.001','NaN','']) assert.throws(()=>parseUsdtAmount(value));
});
test('only explicitly labelled demo networks are accepted',()=>{
  for(const network of ['DEMO-BTC','DEMO-ERC20','DEMO-TRC20','DEMO-BEP20']) assert.equal(validateNetwork(network),network);
  for(const network of ['TRC20','ERC20','Bitcoin Mainnet','Ethereum']) assert.throws(()=>validateNetwork(network));
});
