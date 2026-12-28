const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDecimalUnits } = require('../lib/amounts');

test("parses exact whole and fractional amounts", () => {
  assert.equal(parseDecimalUnits("1", 6), 1_000_000n);
  assert.equal(parseDecimalUnits("12.3456", 6), 12_345_600n);
  assert.equal(parseDecimalUnits("0.000001", 6), 1n);
});
test("does not use floating point and preserves precision", () => {
  assert.equal(parseDecimalUnits("0.123456789123456789", 18), 123456789123456789n);
});
test("rejects zero, negative, exponent and malformed values", () => {
  for (const value of ["0", "-1", "+1", "1e-3", ".5", "1.", "1.2.3", "NaN"]) {
    assert.throws(() => parseDecimalUnits(value, 18), Error, value);
  }
});
test("rejects excess fractional precision", () => {
  assert.throws(() => parseDecimalUnits("0.0000001", 6), /decimal places/);
});
test("accepts surrounding whitespace", () => {
  assert.equal(parseDecimalUnits(" 2.5 ", 2), 250n);
});
test("rejects invalid decimal configuration", () => {
  assert.throws(() => parseDecimalUnits("1", -1), /Invalid amount/);
  assert.throws(() => parseDecimalUnits("1", 37), /Invalid amount/);
});
