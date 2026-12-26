"use strict";
/**
 * Debt Payoff Planner — pure calculation core.
 * All money is integer cents. All debts are ILLUSTRATIVE sample figures
 * for learning, not real accounts or financial advice.
 *
 * Two classic payoff strategies are simulated month by month:
 *  - avalanche: extra money attacks the highest APR first (least interest)
 *  - snowball:  extra money attacks the smallest balance first (quick wins)
 * In both, every debt gets its minimum payment first and the total monthly
 * budget stays constant, so a paid-off debt's minimum rolls into the extra
 * payment for the next target (the "rollover").
 */

const STRATEGIES = ["avalanche", "snowball"];
const MAX_MONTHS = 600; // 50-year safety cap; beyond this the plan is infeasible

const DEFAULT_PLAN = {
  monthlyBudgetCents: 65000, // $650/month total across all debts
  strategy: "avalanche",
  debts: [
    { name: "Store Card",     balanceCents: 120000, aprPct: 29.99, minPaymentCents: 3500,  creditLimitCents: 200000 },
    { name: "Credit Card",    balanceCents: 480000, aprPct: 24.99, minPaymentCents: 12000, creditLimitCents: 600000 },
    { name: "Personal Loan",  balanceCents: 750000, aprPct: 11.5,  minPaymentCents: 16500, creditLimitCents: null },
    { name: "Medical Bill",   balanceCents: 90000,  aprPct: 0,     minPaymentCents: 5000,  creditLimitCents: null },
  ],
};

const round = Math.round;

function validate(plan) {
  const errors = {};
  if (!plan || typeof plan !== "object") return { plan: "Plan object required" };
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  if (!num(plan.monthlyBudgetCents) || plan.monthlyBudgetCents <= 0)
    errors.monthlyBudgetCents = "Monthly budget must be a positive amount (cents)";
  if (!STRATEGIES.includes(plan.strategy)) errors.strategy = "Strategy must be avalanche or snowball";
  if (!Array.isArray(plan.debts) || plan.debts.length === 0 || plan.debts.length > 10) {
    errors.debts = "Provide 1–10 debts";
    return errors;
  }
  const names = new Set();
  plan.debts.forEach((d, i) => {
    const at = `debts[${i}]`;
    if (!d || typeof d !== "object") { errors[at] = "Debt object required"; return; }
    if (typeof d.name !== "string" || !d.name.trim()) errors[`${at}.name`] = "Name required";
    else if (names.has(d.name.trim().toLowerCase())) errors[`${at}.name`] = "Debt names must be unique";
    else names.add(d.name.trim().toLowerCase());
    if (!num(d.balanceCents) || d.balanceCents <= 0) errors[`${at}.balanceCents`] = "Balance must be positive (cents)";
    if (!num(d.aprPct) || d.aprPct < 0 || d.aprPct > 60) errors[`${at}.aprPct`] = "APR must be 0–60%";
    if (!num(d.minPaymentCents) || d.minPaymentCents <= 0) errors[`${at}.minPaymentCents`] = "Minimum payment must be positive (cents)";
    if (d.creditLimitCents !== null && d.creditLimitCents !== undefined &&
        (!num(d.creditLimitCents) || d.creditLimitCents <= 0))
      errors[`${at}.creditLimitCents`] = "Credit limit must be positive (cents) or null";
  });
  return errors;
}

function assertValid(plan) {
  const errors = validate(plan);
  if (Object.keys(errors).length) {
    const err = new Error("Validation failed");
    err.errors = errors;
    throw err;
  }
}

/** Priority order for extra payments. Ties: avalanche → smaller balance; snowball → higher APR. */
function priorityOrder(debts, strategy) {
  return debts
    .map((d, i) => i)
    .sort((a, b) => {
      const x = debts[a], y = debts[b];
      if (strategy === "avalanche") return y.aprPct - x.aprPct || x.balanceCents - y.balanceCents;
      return x.balanceCents - y.balanceCents || y.aprPct - x.aprPct;
    });
}

/**
 * Simulate one strategy. When `minimumsOnly` is true the budget is ignored
 * and each debt gets exactly its minimum (the baseline most people drift in).
 * Returns null months when the plan cannot finish within MAX_MONTHS.
 */
function simulate(plan, strategy, minimumsOnly = false) {
  const state = plan.debts.map((d) => ({ ...d, balance: d.balanceCents, interestPaid: 0, paidOffMonth: null }));
  const order = priorityOrder(plan.debts, strategy);
  const totalMinimums = state.reduce((s, d) => s + d.minPaymentCents, 0);
  const budget = minimumsOnly ? totalMinimums : plan.monthlyBudgetCents;
  let totalInterest = 0, totalPaid = 0, month = 0;
  const balanceByMonth = [state.reduce((s, d) => s + d.balance, 0)];

  while (state.some((d) => d.balance > 0) && month < MAX_MONTHS) {
    month += 1;
    // 1) Interest accrues on the opening balance.
    for (const d of state) {
      if (d.balance <= 0) continue;
      const interest = round(d.balance * (d.aprPct / 100 / 12));
      d.balance += interest;
      d.interestPaid += interest;
      totalInterest += interest;
    }
    // 2) Minimum payments first (never more than the balance).
    let remaining = budget;
    for (const d of state) {
      if (d.balance <= 0 || remaining <= 0) continue;
      const pay = Math.min(d.minPaymentCents, d.balance, remaining);
      d.balance -= pay; remaining -= pay; totalPaid += pay;
    }
    // 3) Extra money to the strategy target(s), in priority order.
    if (!minimumsOnly) {
      for (const i of order) {
        if (remaining <= 0) break;
        const d = state[i];
        if (d.balance <= 0) continue;
        const pay = Math.min(d.balance, remaining);
        d.balance -= pay; remaining -= pay; totalPaid += pay;
      }
    }
    for (const d of state) if (d.balance === 0 && d.paidOffMonth === null) d.paidOffMonth = month;
    balanceByMonth.push(state.reduce((s, d) => s + d.balance, 0));
  }

  const finished = state.every((d) => d.balance === 0);
  return {
    strategy: minimumsOnly ? "minimums-only" : strategy,
    feasible: finished,
    months: finished ? month : null,
    totalInterestCents: totalInterest,
    totalPaidCents: totalPaid,
    payoffOrder: state
      .map((d) => ({ name: d.name, paidOffMonth: d.paidOffMonth, interestPaidCents: d.interestPaid }))
      .sort((a, b) => (a.paidOffMonth ?? Infinity) - (b.paidOffMonth ?? Infinity)),
    balanceByMonthCents: balanceByMonth,
  };
}

function analyze(input = {}) {
  const plan = { ...DEFAULT_PLAN, ...input, debts: input.debts || DEFAULT_PLAN.debts };
  assertValid(plan);
  const totalBalance = plan.debts.reduce((s, d) => s + d.balanceCents, 0);
  const totalMinimums = plan.debts.reduce((s, d) => s + d.minPaymentCents, 0);
  const weightedAprPct = plan.debts.reduce((s, d) => s + d.balanceCents * d.aprPct, 0) / totalBalance;
  const revolving = plan.debts.filter((d) => d.creditLimitCents);
  const utilizationPct = revolving.length
    ? (revolving.reduce((s, d) => s + d.balanceCents, 0) /
       revolving.reduce((s, d) => s + d.creditLimitCents, 0)) * 100
    : null;
  // A debt whose minimum does not cover one month of interest never shrinks.
  const negativeAmortization = plan.debts
    .filter((d) => d.minPaymentCents <= round(d.balanceCents * (d.aprPct / 100 / 12)))
    .map((d) => d.name);

  const result = simulate(plan, plan.strategy);
  const baseline = simulate(plan, plan.strategy, true);
  const warnings = [];
  if (plan.monthlyBudgetCents < totalMinimums)
    warnings.push("Monthly budget is below the sum of minimum payments — minimums cannot all be met.");
  if (negativeAmortization.length)
    warnings.push(`Minimum payment does not cover monthly interest for: ${negativeAmortization.join(", ")}.`);
  if (!result.feasible)
    warnings.push(`Plan does not finish within ${MAX_MONTHS / 12} years at this budget.`);

  return {
    strategy: plan.strategy,
    monthlyBudgetCents: plan.monthlyBudgetCents,
    totalBalanceCents: totalBalance,
    totalMinimumsCents: totalMinimums,
    extraCents: Math.max(0, plan.monthlyBudgetCents - totalMinimums),
    weightedAprPct: round(weightedAprPct * 100) / 100,
    utilizationPct: utilizationPct === null ? null : round(utilizationPct * 10) / 10,
    negativeAmortization,
    warnings,
    result,
    baseline: {
      feasible: baseline.feasible,
      months: baseline.months,
      totalInterestCents: baseline.totalInterestCents,
    },
    savingsVsBaseline: baseline.feasible && result.feasible ? {
      monthsSaved: baseline.months - result.months,
      interestSavedCents: baseline.totalInterestCents - result.totalInterestCents,
    } : null,
    disclaimer: "Sample debts only — illustrative figures for learning, not real accounts or financial advice.",
  };
}

/** Avalanche vs snowball vs minimums-only, same debts and budget. */
function compareStrategies(input = {}) {
  const plan = { ...DEFAULT_PLAN, ...input, debts: input.debts || DEFAULT_PLAN.debts };
  assertValid(plan);
  return [
    simulate(plan, "avalanche"),
    simulate(plan, "snowball"),
    simulate(plan, "avalanche", true),
  ].map(({ balanceByMonthCents, ...rest }) => rest);
}

/** What adding $50 / $100 / $200 a month does to the chosen strategy. */
function sensitivity(input = {}) {
  const plan = { ...DEFAULT_PLAN, ...input, debts: input.debts || DEFAULT_PLAN.debts };
  assertValid(plan);
  return [0, 5000, 10000, 20000].map((extraCents) => {
    const r = simulate({ ...plan, monthlyBudgetCents: plan.monthlyBudgetCents + extraCents }, plan.strategy);
    return {
      extraCents,
      monthlyBudgetCents: plan.monthlyBudgetCents + extraCents,
      feasible: r.feasible,
      months: r.months,
      totalInterestCents: r.totalInterestCents,
    };
  });
}

/** In-memory saved scenarios (reset on restart), like the other sample projects. */
function createStore() {
  let nextId = 1;
  const items = [];
  return {
    list: () => items.map(({ id, name, plan }) => ({ id, name, plan })),
    add(name, planInput) {
      if (typeof name !== "string" || !name.trim()) {
        const err = new Error("Validation failed");
        err.errors = { name: "Scenario name required" };
        throw err;
      }
      const plan = { ...DEFAULT_PLAN, ...planInput, debts: (planInput && planInput.debts) || DEFAULT_PLAN.debts };
      assertValid(plan);
      const item = { id: nextId++, name: name.trim(), plan };
      items.push(item);
      return { id: item.id, name: item.name, plan: item.plan, analysis: analyze(plan) };
    },
    remove(id) {
      const i = items.findIndex((x) => x.id === Number(id));
      if (i === -1) return false;
      items.splice(i, 1);
      return true;
    },
  };
}

module.exports = { STRATEGIES, MAX_MONTHS, DEFAULT_PLAN, validate, priorityOrder, simulate, analyze, compareStrategies, sensitivity, createStore };
