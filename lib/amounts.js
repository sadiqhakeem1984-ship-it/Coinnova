/**
 * Parse a positive decimal asset amount without floating-point arithmetic.
 * Returns the smallest-unit integer as BigInt.
 */
function parseDecimalUnits(value, decimals) {
  if (typeof value !== "string" || !Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
    throw new Error("Invalid amount format.");
  }
  const input = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(input)) {
    throw new Error("Enter a valid positive decimal amount.");
  }
  const [whole, fraction = ""] = input.split(".");
  if (fraction.length > decimals) {
    throw new Error("Amount has more decimal places than this asset supports.");
  }
  const scale = 10n ** BigInt(decimals);
  const fractionalUnits = fraction ? BigInt(fraction.padEnd(decimals, "0") || "0") : 0n;
  const units = BigInt(whole) * scale + fractionalUnits;
  if (units <= 0n) throw new Error("Amount must be greater than zero.");
  return units;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { parseDecimalUnits };
if (typeof window !== 'undefined') window.coinNovaParseDecimalUnits = parseDecimalUnits;
