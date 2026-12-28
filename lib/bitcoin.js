/**
 * Pure Bitcoin Signet amount and UTXO-selection guards.
 * Values are integer satoshis; this module does not sign or broadcast transactions.
 */
const { parseDecimalUnits } = require("./amounts");

const DUST_LIMIT_SATS = 294n;
const INPUT_VBYTES_P2WPKH = 68n;
const OUTPUT_VBYTES_P2WPKH = 31n;
const TX_OVERHEAD_VBYTES = 10n;

function parseBtcSatoshis(value) {
  return parseDecimalUnits(value, 8);
}

function estimateP2wpkhVbytes(inputCount, outputCount) {
  if (!Number.isInteger(inputCount) || inputCount < 1 ||
      !Number.isInteger(outputCount) || outputCount < 1) {
    throw new Error("Transaction input and output counts must be positive integers.");
  }
  return TX_OVERHEAD_VBYTES +
    BigInt(inputCount) * INPUT_VBYTES_P2WPKH +
    BigInt(outputCount) * OUTPUT_VBYTES_P2WPKH;
}

/**
 * Select confirmed Esplora UTXOs. Fee estimate is deliberately conservative
 * and intended for preflight only; final signed vsize must be checked later.
 */
function selectConfirmedUtxos(utxos, targetSats, feeRateSatVbyte, options = {}) {
  if (!Array.isArray(utxos) || utxos.length === 0) {
    throw new Error("No spendable Bitcoin Signet UTXOs were found.");
  }
  if (typeof targetSats !== "bigint" || targetSats <= 0n) {
    throw new Error("Target amount must be positive integer satoshis.");
  }
  if (!Number.isSafeInteger(feeRateSatVbyte) || feeRateSatVbyte < 1) {
    throw new Error("Invalid Bitcoin fee rate.");
  }
  const dustLimit = options.dustLimitSats === undefined ? DUST_LIMIT_SATS : options.dustLimitSats;
  if (typeof dustLimit !== "bigint" || dustLimit < 0n) {
    throw new Error("Invalid dust limit.");
  }

  const seen = new Set();
  const candidates = utxos.map(u => {
    if (!u || typeof u.txid !== "string" || !/^[0-9a-f]{64}$/i.test(u.txid) ||
        !Number.isInteger(u.vout) || u.vout < 0 ||
        !Number.isSafeInteger(u.value) || u.value <= 0 ||
        u.status?.confirmed !== true) {
      throw new Error("Bitcoin UTXO data is invalid or not confirmed.");
    }
    const key = u.txid.toLowerCase() + ":" + u.vout;
    if (seen.has(key)) throw new Error("Duplicate Bitcoin UTXO detected.");
    seen.add(key);
    return { txid: u.txid.toLowerCase(), vout: u.vout, value: BigInt(u.value) };
  }).sort((a, b) => a.value === b.value ? a.txid.localeCompare(b.txid) : (a.value > b.value ? -1 : 1));

  const selected = [];
  let total = 0n;
  for (const candidate of candidates) {
    selected.push(candidate);
    total += candidate.value;
    const feeWithChange = BigInt(feeRateSatVbyte) * estimateP2wpkhVbytes(selected.length, 2);
    if (total >= targetSats + feeWithChange + dustLimit) {
      return { inputs: selected, totalInputSats: total, feeSats: feeWithChange,
        changeSats: total - targetSats - feeWithChange,
        estimatedVbytes: estimateP2wpkhVbytes(selected.length, 2), hasChange: true };
    }
    const feeWithoutChange = BigInt(feeRateSatVbyte) * estimateP2wpkhVbytes(selected.length, 1);
    if (total >= targetSats + feeWithoutChange) {
      return { inputs: selected, totalInputSats: total, feeSats: total - targetSats,
        changeSats: 0n, estimatedVbytes: estimateP2wpkhVbytes(selected.length, 1), hasChange: false };
    }
  }
  throw new Error("Insufficient confirmed Bitcoin Signet balance for amount and estimated fee.");
}

const api = { parseBtcSatoshis, estimateP2wpkhVbytes, selectConfirmedUtxos, DUST_LIMIT_SATS };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.coinNovaBitcoinGuards = api;
