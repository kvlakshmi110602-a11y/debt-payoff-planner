# Debt Payoff Planner

A full-stack sample project by **Venkata Lakshmi Kothapalli** (Full Stack Developer, United States).
It simulates paying off several debts month by month under the two classic strategies —
**avalanche** (extra money attacks the highest APR first) and **snowball** (extra money
attacks the smallest balance first) — and shows the payoff order, total interest, and how
much both beat paying minimums only.

> **Sample data only.** All debts are illustrative figures invented for learning.
> This is not financial advice. No real account or company data is used.

## What it does

- **Four sample debts** totaling **$14,400**: store card $1,200 at 29.99% APR (min $35),
  credit card $4,800 at 24.99% (min $120), personal loan $7,500 at 11.5% (min $165),
  medical bill $900 at 0% (min $50). Minimums total $370/month.
- **Month-by-month simulation**: interest accrues on each opening balance
  (`balance × APR / 12`, integer cents), minimum payments go out first, then the extra
  budget attacks the strategy target. The total budget stays constant, so when a debt
  dies its minimum **rolls over** into the next target.
- **Strategy comparison**: avalanche vs snowball vs minimums-only baseline, same budget.
- **Payoff order + balance curve**: the month each debt dies, interest paid per debt,
  and total balance after every month.
- **Sensitivity**: what adding $50 / $100 / $200 a month does to months and interest.
- **Honest warnings**: budget below the sum of minimums, a minimum that does not cover
  monthly interest (negative amortization — the balance would grow), and plans that
  cannot finish within a 50-year safety cap.
- **Extras**: weighted-average APR (16.82% on the sample set) and revolving credit
  utilization (75% — $6,000 of $8,000 limits).

Default example: $650/month avalanche — debt-free in **27 months** with **$2,533** total
interest (store card gone month 5, credit card month 17, medical bill month 18, personal
loan month 27). Snowball takes the same 27 months but costs **$2,739** interest.
Minimums only drags to **87 months** and **$9,572** interest — so the plan saves about
**$7,039 and 60 months**. Adding $100/month (to $750) cuts it to 22 months.

## Tech stack

React.js, TypeScript, JavaScript, HTML5, CSS3, Node.js REST APIs, Jest-style testing
(Node's built-in test runner, zero runtime dependencies), WCAG accessibility
(labels, `aria-live` results, table captions/scope, visible focus).

## Architecture

One pure core, `lib/debt.js`, holds the sample debts, validation, and the simulation,
shared by the REST API and the tests so UI, API, and tests can never disagree.
`server/server.js` is a zero-dependency Node.js REST API; `public/index.html` is the
accessible demo page and `src/` mirrors it in React + TypeScript. Saved scenarios live
in an in-memory store (reset on restart).

```mermaid
flowchart LR
    UI["Planner UI<br/>React + TypeScript"] --> API["POST /api/analyze<br/>Node.js REST API"]
    API --> CORE["lib/debt.js<br/>monthly simulation"]
    CORE --> OUT["Results<br/>payoff order + interest"]
    API --> VAL["Validation<br/>400 + field errors"]
    CORE --> CMP["Compare + sensitivity<br/>avalanche · snowball · baseline"]
    UI --> SCN["Saved scenarios<br/>in-memory via REST"]
```

![Architecture diagram](docs/architecture.svg)

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/defaults` | Sample debts + default plan |
| POST | `/api/analyze` | Analysis + strategy comparison + sensitivity |
| GET | `/api/scenarios` | List saved scenarios |
| POST | `/api/scenarios` | Save `{ name, plan }` |
| DELETE | `/api/scenarios/:id` | Delete a scenario |

Invalid plans return `400` with per-field errors. All money is integer cents.
Custom debts are accepted in the plan body (1–10 debts, unique names, APR 0–60%).

## Run it

```bash
npm start        # http://localhost:3029  (PORT env var overrides)
npm test         # 15 tests, Node built-in runner, no install needed
```

Try: POST `/api/analyze` with `{}` for the default avalanche plan, then set
`strategy` to `"snowball"` and compare total interest; then drop
`monthlyBudgetCents` to `30000` (below the $370 minimums) and read the warning.

## Honest limits

Fixed APRs and fixed minimum payments (real card minimums shrink with the balance),
no fees, no new spending, no credit-score effects, interest is a simple monthly
approximation of daily accrual. In production, balances/APRs would come from account
services and the UI would never present an estimate as a payoff quote.

Contact: vlakshmik1106@gmail.com · Portfolio: https://venkata-lakshmi-kothapalli.netlify.app/
