const test = require("node:test");
const assert = require("node:assert/strict");
const { parseBtcSatoshis, estimateP2wpkhVbytes, selectConfirmedUtxos } = require("../lib/bitcoin");

const txid = "a".repeat(64);
const utxo = (value, suffix = "a", vout = 0) => ({
  txid: suffix.repeat(64), vout, value, status: { confirmed: true }
});

test("parses BTC as exact integer satoshis", () => {
  assert.equal(parseBtcSatoshis("0.00000001"), 1n);
  assert.equal(parseBtcSatoshis("1.23456789"), 123456789n);
  assert.throws(() => parseBtcSatoshis("0.000000001"), /decimal places/);
  assert.throws(() => parseBtcSatoshis("0"), /greater than zero/);
});

test("estimates conservative P2WPKH virtual size", () => {
  assert.equal(estimateP2wpkhVbytes(1, 2), 168n);
  assert.throws(() => estimateP2wpkhVbytes(0, 2), /positive integers/);
});

test("selects confirmed UTXOs and calculates change with integer fees", () => {
  const result = selectConfirmedUtxos([utxo(100000, "b"), utxo(50000, "c")], 40000n, 2);
  assert.equal(result.inputs.length, 1);
  assert.equal(result.totalInputSats, 100000n);
  assert.equal(result.feeSats, 336n);
  assert.equal(result.changeSats, 59664n);
  assert.equal(result.hasChange, true);
});

test("uses no-change spend when remainder would be dust", () => {
  const result = selectConfirmedUtxos([utxo(40336, "d")], 40000n, 2);
  assert.equal(result.hasChange, false);
  assert.equal(result.changeSats, 0n);
  assert.equal(result.feeSats, 336n);
});

test("rejects unconfirmed, malformed and duplicate UTXOs", () => {
  assert.throws(() => selectConfirmedUtxos([{ ...utxo(50000), status: { confirmed: false } }], 10000n, 2), /not confirmed/);
  assert.throws(() => selectConfirmedUtxos([{ ...utxo(50000), txid: "bad" }], 10000n, 2), /invalid or not confirmed/);
  assert.throws(() => selectConfirmedUtxos([utxo(50000, "e"), utxo(50000, "e")], 10000n, 2), /Duplicate/);
});

test("rejects insufficient funds and invalid fee rates", () => {
  assert.throws(() => selectConfirmedUtxos([utxo(1000, "f")], 10000n, 2), /Insufficient/);
  assert.throws(() => selectConfirmedUtxos([utxo(50000, "1")], 10000n, 0), /fee rate/);
  assert.throws(() => selectConfirmedUtxos([utxo(50000, "2")], 0n, 2), /positive integer/);
});
