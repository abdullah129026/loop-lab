import test from "node:test";
import assert from "node:assert/strict";
import { wilson, formatInterval } from "../src/lib/wilson.js";

// DESIGN.md 3.1 names 18/25 as 52% to 86%. If this ever drifts, the
// interval bar is printing a claim, not a measurement.
test("wilson: 18/25 matches the DESIGN.md example", () => {
  const { lo, hi, rate } = wilson(18, 25);
  assert.equal(Math.round(lo * 100), 52);
  assert.equal(Math.round(hi * 100), 86);
  assert.equal(rate, 0.72);
});

test("wilson: empty set has no interval", () => {
  assert.deepEqual(wilson(0, 0), { lo: 0, hi: 0, rate: 0 });
});

test("wilson: null result (0/10) still has an interval, never an error", () => {
  const { lo, hi } = wilson(0, 10);
  assert.equal(lo, 0);
  assert.ok(hi > 0 && hi < 0.3);
});

test("wilson: perfect run caps at 100%", () => {
  const { hi } = wilson(10, 10);
  assert.equal(hi, 1);
});

test("wilson: interval narrows as n grows", () => {
  const small = wilson(7, 10);
  const big = wilson(70, 100);
  assert.ok(big.hi - big.lo < small.hi - small.lo);
});

test("formatInterval: the printed shape", () => {
  assert.equal(formatInterval(18, 25), "18/25, 52% to 86%");
});
