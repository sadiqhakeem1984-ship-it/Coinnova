/**
 * Pure TRON Nile native-TRX send preflight guards.
 * This module never signs, broadcasts, or contacts a node.
 */
const { parseDecimalUnits } = require("./amounts");
function parseTrxSun(value) { return parseDecimalUnits(value, 6); }
function isBase58TronAddress(value) {
  return typeof value === "string" && /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value);
}
function validateTronUnsignedTransfer(transaction, expected) {
  if (!transaction || typeof transaction !== "object" || Array.isArray(transaction)) throw new Error("TRON node returned an invalid transaction object.");
  if (!expected || !isBase58TronAddress(expected.from) || !isBase58TronAddress(expected.to) || typeof expected.amountSun !== "bigint" || expected.amountSun <= 0n) throw new Error("Expected TRON transfer details are invalid.");
  if (typeof transaction.txID !== "string" || !/^[0-9a-f]{64}$/i.test(transaction.txID)) throw new Error("TRON node did not return a valid transaction ID.");
  const expiration = transaction.raw_data?.expiration;
  if (!Number.isSafeInteger(expiration) || expiration <= (expected.nowMs ?? Date.now())) throw new Error("TRON transaction is expired or has an invalid expiration.");
  const contracts = transaction.raw_data?.contract;
  if (!Array.isArray(contracts) || contracts.length !== 1 || contracts[0]?.type !== "TransferContract") throw new Error("TRON transaction is not exactly one native TRX transfer.");
  const value = contracts[0]?.parameter?.value;
  if (!value || value.owner_address !== expected.from || value.to_address !== expected.to || !Number.isSafeInteger(value.amount) || BigInt(value.amount) !== expected.amountSun) throw new Error("TRON transaction sender, recipient, or amount does not match the reviewed transfer.");
  return { txID: transaction.txID.toLowerCase(), expiration, amountSun: expected.amountSun };
}
/**
 * Estimate the native-transfer bandwidth fee from node-reported account
 * resources and current chain-parameter price. Caller must calculate the
 * serialized signed transaction size; this helper does not guess it.
 */
function estimateTronBandwidthFee({ bandwidthBytes, freeNetLimit, freeNetUsed, netLimit, netUsed, feeSunPerByte }) {
  const values = [bandwidthBytes, freeNetLimit, freeNetUsed, netLimit, netUsed, feeSunPerByte];
  if (!values.every(Number.isSafeInteger) || values.some(value => value < 0) || bandwidthBytes === 0 || feeSunPerByte === 0 || freeNetUsed > freeNetLimit || netUsed > netLimit) throw new Error("TRON bandwidth/resource estimate is invalid.");
  const available = (freeNetLimit - freeNetUsed) + (netLimit - netUsed);
  const shortfall = Math.max(0, bandwidthBytes - available);
  return { bandwidthBytes, availableBandwidth: available, shortfallBytes: shortfall, estimatedFeeSun: BigInt(shortfall) * BigInt(feeSunPerByte) };
}
function validateTronBroadcastResponse(response) {
  if (!response || response.result !== true || typeof response.txid !== "string" || !/^[0-9a-f]{64}$/i.test(response.txid)) throw new Error(response?.message || "TRON node did not accept the signed transaction.");
  return { txID: response.txid.toLowerCase(), accepted: true, solidified: false };
}
function validateTronSolidifiedTransfer(transaction, expected) {
  const checked = validateTronUnsignedTransfer(transaction, expected);
  const execution = transaction.ret?.[0]?.contractRet;
  if (execution !== "SUCCESS") throw new Error("TRON transaction is solidified but execution did not report SUCCESS.");
  return { ...checked, solidified: true, execution };
}
const api = { parseTrxSun, isBase58TronAddress, validateTronUnsignedTransfer, estimateTronBandwidthFee, validateTronBroadcastResponse, validateTronSolidifiedTransfer };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.coinNovaTronGuards = api;
