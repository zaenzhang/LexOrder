import { expect, test } from "bun:test";
import { calculateContingency, calculateFeeTiers, validateFeeTiers } from "./contingency.js";
import { decimal, minor, sumMoney } from "./money.js";
import type { ContingencyCalculationInput, FeeTier } from "./schema.js";

const tiers: FeeTier[] = [{ upTo: "100.00", rateBps: 1000 }, { upTo: null, rateBps: 500 }];

function request(overrides: Partial<ContingencyCalculationInput> = {}): ContingencyCalculationInput {
  return {
    terms: { baseFee: "2.00", basis: "received", triggerCondition: "Synthetic result received", tiers },
    currency: "CNY", resultAmount: "200.00", triggerMet: true,
    referenceRealizedAmount: null, otherServiceFees: "3.00", provinceCode: "CN-34", ...overrides,
  };
}

test("P8: integer minor units preserve decimal sums and maximum supported money precision", () => {
  expect(sumMoney(["0.10", "0.20"])).toBe(30n);
  expect(decimal(minor("999999999999.99"))).toBe("999999999999.99");
  expect(minor(" 1.2 ")).toBe(120n);
  expect(decimal(-1n)).toBe("-0.01");
});

test("P8: tier boundaries count each band once and round each band to a fen", () => {
  expect(calculateFeeTiers(0n, tiers)).toEqual({ amount: 0n, slices: [] });
  expect(calculateFeeTiers(10000n, tiers).amount).toBe(1000n);
  const above = calculateFeeTiers(20000n, tiers);
  expect(above.amount).toBe(1500n);
  expect(above.slices.map(slice => ({ base: slice.base, amount: slice.amount }))).toEqual([
    { base: "100.00", amount: "10.00" }, { base: "100.00", amount: "5.00" },
  ]);
  const pennies: FeeTier[] = [{ upTo: "0.01", rateBps: 5000 }, { upTo: null, rateBps: 5000 }];
  expect(calculateFeeTiers(2n, pennies).amount).toBe(2n);
});

test("P8: unordered, duplicate, zero and nonterminal open-ended fee bands are rejected", () => {
  const invalid: FeeTier[][] = [
    [], [{ upTo: "100.00", rateBps: 1000 }],
    [{ upTo: "0.00", rateBps: 1000 }, { upTo: null, rateBps: 500 }],
    [{ upTo: "100.00", rateBps: 1000 }, { upTo: "100.00", rateBps: 500 }, { upTo: null, rateBps: 100 }],
    [{ upTo: "100.00", rateBps: 1000 }, { upTo: "50.00", rateBps: 500 }, { upTo: null, rateBps: 100 }],
    [{ upTo: null, rateBps: 1000 }, { upTo: "100.00", rateBps: 500 }],
  ];
  for (const bands of invalid) {
    let failure: unknown;
    try { validateFeeTiers(bands); }
    catch (error) { failure = error; }
    expect(failure).toMatchObject({ status: 400, code: "fee_tiers" });
  }
});

test("P8: unmet trigger keeps only the base fee and foreign currency is never silently converted", () => {
  const waiting = calculateContingency(request({ triggerMet: false }));
  expect(waiting).toMatchObject({ baseFee: "2.00", variableFee: "0.00", total: "2.00", slices: [] });
  expect(waiting.reference).toMatchObject({ limit: null, comparedServiceFees: "5.00", exceeds: null });
  const triggered = calculateContingency(request());
  expect(triggered).toMatchObject({ baseFee: "2.00", variableFee: "15.00", total: "17.00" });
  expect(triggered.reference.comparedServiceFees).toBe("20.00");
  const foreign = calculateContingency(request({ currency: "EUR", referenceRealizedAmount: "200.00" }));
  expect(foreign.currency).toBe("EUR");
  expect(foreign.total).toBe("17.00");
  expect(foreign.reference).toMatchObject({ realizedAmount: "200.00", limit: null, exceeds: null, slices: [] });
});
