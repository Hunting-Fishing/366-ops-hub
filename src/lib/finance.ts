import type { Currency, OpsCost, OpsProject, OpsTask, OpsTaskStep } from './types';

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  ratePhpPerUsd: number
): number {
  const rate = Number(ratePhpPerUsd || 58);
  const val = Number(amount || 0);
  if (from === to) return val;
  if (to === 'PHP' && from === 'USD') return val * rate;
  if (to === 'USD' && from === 'PHP') return val / rate;
  return val;
}

export interface PriceTotals {
  quoted: number;
  paid: number;
  combined: number;
}

export function computeRoadmapTotals(
  project: OpsProject,
  tasks: OpsTask[],
  steps: OpsTaskStep[]
): PriceTotals {
  let quoted = 0;
  let paid = 0;
  const target = project.default_currency;
  const rate = project.exchange_rate_php;

  for (const t of tasks) {
    if (t.fee_estimate != null && Number(t.fee_estimate) > 0) {
      const amt = convertCurrency(t.fee_estimate, t.fee_currency || target, target, rate);
      if (t.price_paid) paid += amt;
      else quoted += amt;
    }
  }
  for (const st of steps) {
    if (st.quote_price != null && Number(st.quote_price) > 0) {
      const amt = convertCurrency(st.quote_price, st.quote_currency || target, target, rate);
      if (st.price_paid) paid += amt;
      else quoted += amt;
    }
  }
  return { quoted, paid, combined: quoted + paid };
}

export function computeCombinedTotals(
  project: OpsProject,
  tasks: OpsTask[],
  steps: OpsTaskStep[],
  costs: OpsCost[]
): PriceTotals {
  const roadmap = computeRoadmapTotals(project, tasks, steps);
  let quoted = roadmap.quoted;
  let paid = roadmap.paid;
  const target = project.default_currency;
  const rate = project.exchange_rate_php;

  for (const c of costs) {
    const amt = convertCurrency(Number(c.amount || 0), c.currency, target, rate);
    if (c.status === 'paid') paid += amt;
    else quoted += amt;
  }
  return { quoted, paid, combined: quoted + paid };
}
