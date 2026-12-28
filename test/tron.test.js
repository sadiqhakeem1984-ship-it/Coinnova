const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseTrxSun, isBase58TronAddress, parseSafeTronNodeInteger, validateTronUnsignedTransfer,
  validateTronBroadcastResponse, validateTronSolidifiedTransfer
} = require("../lib/tron");

const from = "TJRabPrwbZy45sbavfcjinPJC18kjpRTv8";
const to = "TNPeeEaF9e6K5o6aV4x6z3pYQz8j4k8hXx";
const txid = "ab".repeat(32);
const nowMs = 1_800_000_000_000;
const transaction = (overrides = {}) => ({
  txID: txid,
  raw_data: {
    expiration: nowMs + 60_000,
    contract: [{ type: "TransferContract", parameter: { value: {
      owner_address: from, to_address: to, amount: 2_500_000
    } } }]
  },
  ...overrides
});
const expected = { from, to, amountSun: 2_500_000n, nowMs };

test("parses TRX into exact integer sun", () => {
  assert.equal(parseTrxSun("1"), 1_000_000n);
  assert.equal(parseTrxSun("0.000001"), 1n);
  assert.equal(parseTrxSun("12.345678"), 12_345_678n);
  assert.throws(() => parseTrxSun("0.0000001"), /decimal places/);
  assert.throws(() => parseTrxSun("0"), /greater than zero/);
});

test("checks Base58 TRON address shape", () => {
  assert.equal(isBase58TronAddress(from), true);
  assert.equal(isBase58TronAddress("0x1234"), false);
  assert.equal(isBase58TronAddress("T0" + "a".repeat(33)), false);
});

test("rejects unsafe or malformed numeric values from TRON node APIs", () => {
  assert.equal(parseSafeTronNodeInteger(12_345, "balance"), 12_345);
  assert.equal(parseSafeTronNodeInteger(0, "balance"), 0);
  assert.throws(() => parseSafeTronNodeInteger(Number.MAX_SAFE_INTEGER + 1, "balance"), /safe integer range/);
  assert.throws(() => parseSafeTronNodeInteger(-1, "balance"), /safe integer range/);
  assert.throws(() => parseSafeTronNodeInteger("123", "balance"), /safe integer range/);
  assert.throws(() => parseSafeTronNodeInteger(NaN, "balance"), /safe integer range/);
});

test("accepts only matching unsigned native TRX transaction", () => {
  assert.deepEqual(validateTronUnsignedTransfer(transaction(), expected), {
    txID: txid, expiration: nowMs + 60_000, amountSun: 2_500_000n
  });
  assert.throws(() => validateTronUnsignedTransfer(transaction({ txID: "cd".repeat(32) }), {
    ...expected, txID: txid
  }), /does not match the original broadcast transaction/);
  assert.throws(() => validateTronUnsignedTransfer(transaction(), {
    ...expected, txID: "not-a-transaction-id"
  }), /does not match the original broadcast transaction/);
  assert.throws(() => validateTronUnsignedTransfer(transaction({
    raw_data: { expiration: nowMs + 60_000, contract: [{ type: "TriggerSmartContract", parameter: { value: {} } }] }
  }), expected), /not exactly one native TRX transfer/);
  assert.throws(() => validateTronUnsignedTransfer(transaction({
    raw_data: { expiration: nowMs + 60_000, contract: [{ type: "TransferContract", parameter: { value: {
      owner_address: from, to_address: to, amount: 2_500_001
    } } }] }
  }), expected), /does not match/);
  assert.throws(() => validateTronUnsignedTransfer(transaction({ txID: "bad" }), expected), /valid transaction ID/);
  assert.throws(() => validateTronUnsignedTransfer(transaction({
    raw_data: { expiration: nowMs + 180_000, contract: [{ type: "TransferContract", parameter: { value: {
      owner_address: from, to_address: to, amount: 2_500_000
    } } }] }
  }), expected), /unsafe expiration/);
  assert.throws(() => validateTronUnsignedTransfer(transaction({
    raw_data: { expiration: nowMs - 1, contract: [{ type: "TransferContract", parameter: { value: {
      owner_address: from, to_address: to, amount: 2_500_000
    } } }] }
  }), expected), /expired/);
});

test("broadcast acknowledgement remains pending until solidified", () => {
  assert.deepEqual(validateTronBroadcastResponse({ result: true, txid }), {
    txID: txid, accepted: true, solidified: false
  });
  assert.throws(() => validateTronBroadcastResponse({ result: false, txid }), /did not accept/);
});

test("solidified success must match the original txID and explicit SUCCESS execution", () => {
  const expectedOriginal = { ...expected, txID: txid };
  const solidified = transaction({ ret: [{ contractRet: "SUCCESS" }] });
  assert.equal(validateTronSolidifiedTransfer(solidified, expectedOriginal).solidified, true);
  assert.throws(() => validateTronSolidifiedTransfer(transaction({ txID: "cd".repeat(32), ret: [{ contractRet: "SUCCESS" }] }), expectedOriginal), /does not match the original broadcast transaction/);
  assert.throws(() => validateTronSolidifiedTransfer(transaction({ ret: [{ contractRet: "REVERT" }] }), expectedOriginal), /did not report SUCCESS/);
  assert.throws(() => validateTronSolidifiedTransfer(transaction(), expectedOriginal), /did not report SUCCESS/);
});
