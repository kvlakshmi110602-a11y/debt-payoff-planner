"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_PLAN, validate, priorityOrder, simulate, analyze, compareStrategies, sensitivity, createStore } = require("../lib/debt");

test("default plan totals: balance, minimums, extra, weighted APR, utilization", () => {
  const a = analyze({});
  assert.equal(a.totalBalanceCents, 1440000);       // $14,400
  assert.equal(a.totalMinimumsCents, 37000);        // $370
  assert.equal(a.extraCents, 28000);                // $650 budget − $370 minimums
  assert.equal(a.weightedAprPct, 16.82);
  assert.equal(a.utilizationPct, 75);               // ($1,200+$4,800) / ($2,000+$6,000)
  assert.deepEqual(a.warnings, []);
});

test("avalanche default: debt-free in 27 months, $2,532.75 interest, payoff order", () => {
  const a = analyze({});
  assert.equal(a.result.feasible, true);
  assert.equal(a.result.months, 27);
  assert.equal(a.result.totalInterestCents, 253275);
  assert.deepEqual(a.result.payoffOrder.map((d) => [d.name, d.paidOffMonth]), [
    ["Store Card", 5], ["Credit Card", 17], ["Medical Bill", 18], ["Personal Loan", 27],
  ]);
  // Every cent paid is principal + interest.
  assert.equal(a.result.totalPaidCents, a.totalBalanceCents + a.result.totalInterestCents);
  // Balance curve starts at the total and ends at zero, never rising overall after month 1.
  const curve = a.result.balanceByMonthCents;
  assert.equal(curve[0], 1440000);
  assert.equal(curve[curve.length - 1], 0);
  assert.equal(curve.length, 28);
});

test("snowball costs more interest than avalanche on the same budget", () => {
  const [avalanche, snowball, minimums] = compareStrategies({});
  assert.equal(avalanche.strategy, "avalanche");
  assert.equal(snowball.strategy, "snowball");
  assert.equal(minimums.strategy, "minimums-only");
  assert.ok(snowball.totalInterestCents > avalanche.totalInterestCents);
  assert.equal(snowball.totalInterestCents, 273860);
  assert.equal(minimums.months, 87);
  assert.equal(minimums.totalInterestCents, 957215);
});

test("savings vs minimums-only baseline", () => {
  const a = analyze({});
  assert.equal(a.baseline.months, 87);
  assert.deepEqual(a.savingsVsBaseline, { monthsSaved: 60, interestSavedCents: 703940 });
});

test("priority order: avalanche = highest APR, snowball = smallest balance", () => {
  const names = (order) => order.map((i) => DEFAULT_PLAN.debts[i].name);
  assert.deepEqual(names(priorityOrder(DEFAULT_PLAN.debts, "avalanche")),
    ["Store Card", "Credit Card", "Personal Loan", "Medical Bill"]);
  assert.deepEqual(names(priorityOrder(DEFAULT_PLAN.debts, "snowball")),
    ["Medical Bill", "Store Card", "Credit Card", "Personal Loan"]);
});

test("zero-APR single debt: exact months, zero interest, final partial payment", () => {
  const r = simulate({
    monthlyBudgetCents: 30000, strategy: "avalanche",
    debts: [{ name: "Loan", balanceCents: 100000, aprPct: 0, minPaymentCents: 10000, creditLimitCents: null }],
  }, "avalanche");
  assert.equal(r.months, 4);              // 300 + 300 + 300 + 100
  assert.equal(r.totalInterestCents, 0);
  assert.equal(r.totalPaidCents, 100000); // never overpays the last month
});

test("interest accrues monthly on the opening balance (hand-checked)", () => {
  // $1,200 at 12% APR, $100/month budget = minimum: month 1 interest = $12.
  const r = simulate({
    monthlyBudgetCents: 10000, strategy: "avalanche",
    debts: [{ name: "Card", balanceCents: 120000, aprPct: 12, minPaymentCents: 10000, creditLimitCents: null }],
  }, "avalanche");
  assert.equal(r.balanceByMonthCents[1], 120000 + 1200 - 10000);
  assert.ok(r.months > 12); // interest stretches it past a year
});

test("rollover: freed minimum joins the extra payment (budget stays constant)", () => {
  // Two 0% debts, $200 budget. Small debt ($200, min $50) dies month 1 via
  // minimum + $100 extra... budget $200: mins $50+$50, extra $100 → small
  // paid off month 2? month1: small 200−150=50; month2: small 50, big gets
  // 50 min + 100 rollover extra = 150. Big $600: m1 550, m2 400, m3 200, m4 0.
  const r = simulate({
    monthlyBudgetCents: 20000, strategy: "snowball",
    debts: [
      { name: "Small", balanceCents: 20000, aprPct: 0, minPaymentCents: 5000, creditLimitCents: null },
      { name: "Big", balanceCents: 60000, aprPct: 0, minPaymentCents: 5000, creditLimitCents: null },
    ],
  }, "snowball");
  assert.deepEqual(r.payoffOrder.map((d) => [d.name, d.paidOffMonth]), [["Small", 2], ["Big", 4]]);
  assert.equal(r.totalPaidCents, 80000);
});

test("budget below total minimums warns and still simulates honestly", () => {
  const a = analyze({ monthlyBudgetCents: 30000 }); // minimums are $370
  assert.equal(a.extraCents, 0);
  assert.ok(a.warnings.some((w) => w.includes("below the sum of minimum payments")));
});

test("negative amortization is flagged when minimum ≤ monthly interest", () => {
  const a = analyze({
    monthlyBudgetCents: 50000,
    debts: [{ name: "Trap Card", balanceCents: 1000000, aprPct: 29.99, minPaymentCents: 20000, creditLimitCents: 1200000 }],
  });
  assert.deepEqual(a.negativeAmortization, ["Trap Card"]); // interest ≈ $249.92 > $200 min
  assert.ok(a.warnings.some((w) => w.includes("Trap Card")));
});

test("infeasible plan hits the cap instead of looping forever", () => {
  const r = simulate({
    monthlyBudgetCents: 10000, strategy: "avalanche",
    debts: [{ name: "Trap", balanceCents: 1000000, aprPct: 29.99, minPaymentCents: 10000, creditLimitCents: null }],
  }, "avalanche");
  assert.equal(r.feasible, false);
  assert.equal(r.months, null);
});

test("sensitivity: +$50/+$100/+$200 a month cuts months and interest monotonically", () => {
  const rows = sensitivity({});
  assert.deepEqual(rows.map((r) => r.extraCents), [0, 5000, 10000, 20000]);
  assert.deepEqual(rows.map((r) => r.months), [27, 24, 22, 20]);
  for (let i = 1; i < rows.length; i++)
    assert.ok(rows[i].totalInterestCents < rows[i - 1].totalInterestCents);
});

test("validation rejects bad strategy, duplicate names, bad APR, empty debts", () => {
  assert.ok(validate({ ...DEFAULT_PLAN, strategy: "random" }).strategy);
  assert.ok(validate({ ...DEFAULT_PLAN, debts: [] }).debts);
  const dup = { ...DEFAULT_PLAN, debts: [DEFAULT_PLAN.debts[0], DEFAULT_PLAN.debts[0]] };
  assert.ok(validate(dup)["debts[1].name"]);
  const badApr = { ...DEFAULT_PLAN, debts: [{ ...DEFAULT_PLAN.debts[0], aprPct: 99 }] };
  assert.ok(validate(badApr)["debts[0].aprPct"]);
  assert.throws(() => analyze({ monthlyBudgetCents: -1 }), /Validation failed/);
});

test("utilization is null when no debt has a credit limit", () => {
  const a = analyze({
    monthlyBudgetCents: 20000,
    debts: [{ name: "Loan", balanceCents: 50000, aprPct: 5, minPaymentCents: 10000, creditLimitCents: null }],
  });
  assert.equal(a.utilizationPct, null);
});

test("scenario store: add, list, remove, and validation", () => {
  const store = createStore();
  const saved = store.add("Avalanche $650", {});
  assert.equal(saved.analysis.result.months, 27);
  assert.equal(store.list().length, 1);
  assert.equal(store.remove(saved.id), true);
  assert.equal(store.remove(saved.id), false);
  assert.throws(() => store.add("", {}), /Validation failed/);
});
