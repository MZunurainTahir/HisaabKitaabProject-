import { prettyDate, rs } from '../lib/format.js';

export function StatCards({ summary }) {
  const cards = [
    ['Total spent', rs(summary.totalPaisa)],
    ['Expenses', summary.expenseCount],
    ['Average per person', rs(summary.perPersonPaisa)],
    ['Largest expense', summary.largest ? `${rs(summary.largest.amountPaisa)}` : '–', summary.largest?.description]
  ];
  return (
    <div className="stat-grid">
      {cards.map(([label, value, sub]) => (
        <div className="stat" key={label}>
          <span className="stat-label">{label}</span>
          <strong className="stat-value">{value}</strong>
          {sub && <span className="stat-sub">{sub}</span>}
        </div>
      ))}
    </div>
  );
}

export function BudgetBar({ summary }) {
  if (!summary.budgetPaisa) return <p className="muted">No budget set. A leader can set one under Members &amp; settings.</p>;
  const pct = summary.budgetUsedPercent;
  const state = pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
  return (
    <div>
      <div className="bar" role="progressbar" aria-valuenow={Math.min(pct, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
        <div className={`bar-fill bar-${state}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="muted">
        {rs(summary.totalPaisa)} spent of {rs(summary.budgetPaisa)} target ({pct}%)
        {pct > 100 ? ` · over budget by ${rs(summary.totalPaisa - summary.budgetPaisa)}` : ` · ${rs(summary.budgetPaisa - summary.totalPaisa)} remaining`}
      </p>
    </div>
  );
}

export function CategoryBars({ totals }) {
  const byCategory = Object.entries(totals || {}).map(([category, totalPaisa]) => ({ category, totalPaisa })).sort((a, b) => b.totalPaisa - a.totalPaisa);
  if (byCategory.length === 0) return <p className="muted">No expenses yet.</p>;
  const max = byCategory[0].totalPaisa;
  return (
    <ul className="bars">
      {byCategory.map(c => (
        <li key={c.category}>
          <span className="bars-label">{c.category}</span>
          <span className="bars-track"><span className="bars-fill" style={{ width: `${(c.totalPaisa / max) * 100}%` }} /></span>
          <span className="bars-value">{rs(c.totalPaisa)}</span>
        </li>
      ))}
    </ul>
  );
}

export function TopExpenses({ expenses }) {
  if (!expenses || expenses.length === 0) return <p className="muted">No expenses yet.</p>;
  return (
    <ul className="activity">
      {expenses.map(e => (
        <li key={`${e.date}-${e.description}`}>
          <span>{e.description} <strong className="bars-value">{rs(e.amountPaisa)}</strong></span>
          <time dateTime={e.date}>{prettyDate(e.date)}</time>
        </li>
      ))}
    </ul>
  );
}

export function DailyBars({ summary }) {
  if (summary.byDay.length === 0) return null;
  const max = Math.max(...summary.byDay.map(d => d.totalPaisa));
  return (
    <div className="timeline" role="img" aria-label="Daily spending">
      {summary.byDay.map(d => (
        <div key={d.date} className="timeline-col" title={`${d.date}: ${rs(d.totalPaisa)}`}>
          <span className="timeline-bar" style={{ height: `${Math.max(6, (d.totalPaisa / max) * 100)}%` }} />
          <span className="timeline-label">{d.date.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}
