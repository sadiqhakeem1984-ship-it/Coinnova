/**
 * Pure TRON Nile native-TRX send preflight guards.
 * This module never signs, broadcasts, or contacts a node.
 */
const parseDecimalUnits = typeof module !== "undefined" && module.exports
  ? require("./amounts").parseDecimalUnits
  : (...args) => window.coinNovaParseDecimalUnits(...args);

function parseTrxSun(value) {
  return parseDecimalUnits(value, 6);
}

function isBase58TronAddress(value) {
  return typeof value === "string" && /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value);
}

/**
 * TRON's JSON API exposes integer balances/resources as JavaScript numbers.
 * Reject unsafe or malformed values instead of silently accepting rounded data.
 */
function parseSafeTronNodeInteger(value, label = "TRON node integer") {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(label + " is missing, negative, or outside JavaScript's safe integer range.");
  }
  return value;
}

/**
 * Validate the unsigned transaction returned by Nile /wallet/createtransaction.
 * The request must use visible:true so owner_address/to_address are Base58.
 */
function validateTronUnsignedTransfer(transaction, expected) {
  if (!transaction || typeof transaction !== "object" || Array.isArray(transaction)) {
    throw new Error("TRON node returned an invalid transaction object.");
  }
  if (!expected || !isBase58TronAddress(expected.from) || !isBase58TronAddress(expected.to) ||
      typeof expected.amountSun !== "bigint" || expected.amountSun <= 0n) {
    throw new Error("Expected TRON transfer details are invalid.");
  }
  if (typeof transaction.txID !== "string" || !/^[0-9a-f]{64}$/i.test(transaction.txID)) {
    throw new Error("TRON node did not return a valid transaction ID.");
  }
  if (expected.txID !== undefined && (typeof expected.txID !== "string" || transaction.txID.toLowerCase() !== expected.txID.toLowerCase())) {
    throw new Error("TRON transaction ID does not match the original broadcast transaction.");
  }
  const nowMs = expected.nowMs ?? Date.now();
  const expiration = transaction.raw_data?.expiration;
  if (!Number.isSafeInteger(expiration) || expiration <= nowMs || expiration > nowMs + 120_000) {
    throw new Error("TRON transaction is expired or has an unsafe expiration.");
  }
  const contracts = transaction.raw_data?.contract;
  if (!Array.isArray(contracts) || contracts.length !== 1 || contracts[0]?.type !== "TransferContract") {
    throw new Error("TRON transaction is not exactly one native TRX transfer.");
  }
  const value = contracts[0]?.parameter?.value;
  if (!value || value.owner_address !== expected.from || value.to_address !== expected.to ||
      !Number.isSafeInteger(value.amount) || BigInt(value.amount) !== expected.amountSun) {
    throw new Error("TRON transaction sender, recipient, or amount does not match the reviewed transfer.");
  }
  return { txID: transaction.txID.toLowerCase(), expiration, amountSun: expected.amountSun };
}

/**
 * A positive broadcast acknowledgement means accepted for processing only,
 * not solidified or successful execution.
 */
function validateTronBroadcastResponse(response) {
  if (!response || response.result !== true || typeof response.txid !== "string" ||
      !/^[0-9a-f]{64}$/i.test(response.txid)) {
    throw new Error(response?.message || "TRON node did not accept the signed transaction.");
  }
  return { txID: response.txid.toLowerCase(), accepted: true, solidified: false };
}

function validateTronSolidifiedTransfer(transaction, expected) {
  const checked = validateTronUnsignedTransfer(transaction, expected);
  const execution = transaction.ret?.[0]?.contractRet;
  if (execution !== "SUCCESS") {
    throw new Error("TRON transaction is solidified but execution did not report SUCCESS.");
  }
  return { ...checked, solidified: true, execution };
}

const api = { parseTrxSun, isBase58TronAddress, parseSafeTronNodeInteger, validateTronUnsignedTransfer,
  validateTronBroadcastResponse, validateTronSolidifiedTransfer };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.coinNovaTronGuards = api;
