export type Strategy = "avalanche" | "snowball";

export interface Debt {
  name: string;
  balanceCents: number;
  aprPct: number;
  minPaymentCents: number;
  creditLimitCents: number | null;
}

export interface PayoffPlan {
  monthlyBudgetCents: number;
  strategy: Strategy;
  debts: Debt[];
}

export interface PayoffEntry {
  name: string;
  paidOffMonth: number | null;
  interestPaidCents: number;
}

export interface Analysis {
  strategy: Strategy;
  monthlyBudgetCents: number;
  totalBalanceCents: number;
  totalMinimumsCents: number;
  extraCents: number;
  weightedAprPct: number;
  utilizationPct: number | null;
  negativeAmortization: string[];
  warnings: string[];
  result: {
    feasible: boolean;
    months: number | null;
    totalInterestCents: number;
    totalPaidCents: number;
    payoffOrder: PayoffEntry[];
    balanceByMonthCents: number[];
  };
  baseline: { feasible: boolean; months: number | null; totalInterestCents: number };
  savingsVsBaseline: { monthsSaved: number; interestSavedCents: number } | null;
  disclaimer: string;
}
