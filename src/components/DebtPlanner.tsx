import { useState } from "react";
import type { FormEvent } from "react";
import type { Analysis, Strategy } from "../types";

const money = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

/** Accessible planner form; all math happens server-side in lib/debt.js via POST /api/analyze. */
export function DebtPlanner() {
  const [budgetDollars, setBudgetDollars] = useState(650);
  const [strategy, setStrategy] = useState<Strategy>("avalanche");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState("");

  async function onSubmit(ev: FormEvent) {
    ev.preventDefault();
    setError("");
    const res = await fetch("/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyBudgetCents: Math.round(budgetDollars * 100), strategy }),
    });
    const data = await res.json();
    if (!res.ok) { setError(Object.values(data.fields ?? { e: data.error }).join(" ")); return; }
    setAnalysis(data.analysis as Analysis);
  }

  return (
    <main>
      <h1>Debt Payoff Planner</h1>
      <p>Sample debts only — illustrative figures, not real accounts or financial advice.</p>
      <form onSubmit={onSubmit} aria-describedby="debt-error">
        <label>Monthly budget ($)
          <input type="number" min="1" value={budgetDollars}
                 onChange={(e) => setBudgetDollars(Number(e.target.value))} required />
        </label>
        <label>Strategy
          <select value={strategy} onChange={(e) => setStrategy(e.target.value as Strategy)}>
            <option value="avalanche">Avalanche — highest APR first</option>
            <option value="snowball">Snowball — smallest balance first</option>
          </select>
        </label>
        <button type="submit">Run plan</button>
      </form>
      <p id="debt-error" role="alert">{error}</p>
      <section aria-live="polite">
        {analysis && (
          <>
            {analysis.warnings.map((w) => <p key={w} role="alert">{w}</p>)}
            <h2>Debt-free in {analysis.result.months} months ({analysis.strategy})</h2>
            <p>Total interest {money(analysis.result.totalInterestCents)} on{" "}
               {money(analysis.totalBalanceCents)} of debt
               {analysis.savingsVsBaseline &&
                 <> — {money(analysis.savingsVsBaseline.interestSavedCents)} and{" "}
                    {analysis.savingsVsBaseline.monthsSaved} months saved vs minimums only</>}.</p>
            <table>
              <caption>Payoff order</caption>
              <thead><tr><th scope="col">Debt</th><th scope="col">Paid off</th><th scope="col">Interest</th></tr></thead>
              <tbody>
                {analysis.result.payoffOrder.map((d) => (
                  <tr key={d.name}><td>{d.name}</td><td>month {d.paidOffMonth}</td><td>{money(d.interestPaidCents)}</td></tr>
                ))}
              </tbody>
            </table>
            <p>{analysis.disclaimer}</p>
          </>
        )}
      </section>
    </main>
  );
}
