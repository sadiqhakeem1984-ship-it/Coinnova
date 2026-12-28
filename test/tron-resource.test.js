const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseTrxSun, isBase58TronAddress, isValidTronAddress, validateTronUnsignedTransfer,
  estimateTronBandwidthFee, validateTronBroadcastResponse, validateTronSolidifiedTransfer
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

test("checks Base58 TRON address shape and checksum", async () => {
  assert.equal(isBase58TronAddress(from), true);
  assert.equal(isBase58TronAddress("0x1234"), false);
  assert.equal(isBase58TronAddress("T0" + "a".repeat(33)), false);
  // Checksum validation is authoritative; shape alone is not.
  assert.equal(await isValidTronAddress(from), false);
  assert.equal(await isValidTronAddress(to), false);
});

test("accepts only matching unsigned native TRX transaction", () => {
  assert.deepEqual(validateTronUnsignedTransfer(transaction(), expected), {
    txID: txid, expiration: nowMs + 60_000, amountSun: 2_500_000n
  });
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
    raw_data: { expiration: nowMs - 1, contract: [{ type: "TransferContract", parameter: { value: {
      owner_address: from, to_address: to, amount: 2_500_000
    } } }] }
  }), expected), /expired/);
});

test("estimates bandwidth shortfall using integer sun arithmetic", () => {
  assert.deepEqual(estimateTronBandwidthFee({
    bandwidthBytes: 300, freeNetLimit: 150, freeNetUsed: 50,
    netLimit: 100, netUsed: 0, feeSunPerByte: 1000
  }), { bandwidthBytes: 300, availableBandwidth: 200, shortfallBytes: 100, estimatedFeeSun: 100_000n });
  assert.equal(estimateTronBandwidthFee({
    bandwidthBytes: 100, freeNetLimit: 150, freeNetUsed: 50,
    netLimit: 100, netUsed: 0, feeSunPerByte: 1000
  }).estimatedFeeSun, 0n);
  assert.throws(() => estimateTronBandwidthFee({
    bandwidthBytes: 100, freeNetLimit: 10, freeNetUsed: 11,
    netLimit: 100, netUsed: 0, feeSunPerByte: 1000
  }), /invalid/);
});

test("broadcast acknowledgement remains pending until solidified", () => {
  assert.deepEqual(validateTronBroadcastResponse({ result: true, txid }), {
    txID: txid, accepted: true, solidified: false
  });
  assert.throws(() => validateTronBroadcastResponse({ result: false, txid }), /did not accept/);
});

test("solidified success requires matching transfer and SUCCESS execution", () => {
  const solidified = transaction({ ret: [{ contractRet: "SUCCESS" }] });
  assert.equal(validateTronSolidifiedTransfer(solidified, expected).solidified, true);
  assert.throws(() => validateTronSolidifiedTransfer(transaction({ ret: [{ contractRet: "REVERT" }] }), expected), /did not report SUCCESS/);
  assert.throws(() => validateTronSolidifiedTransfer(transaction(), expected), /did not report SUCCESS/);
});
