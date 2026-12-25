import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, PieChart, Pie } from 'recharts';
import { rs } from '../lib/format.js';

const COLORS = ['#0d9488', '#2563eb', '#f59e0b', '#8b5cf6', '#ec4899', '#10b981', '#64748b'];

export function StatCards({ summary }) {
  const cards = [
    ['Total spent', rs(summary.totalPaisa)],
    ['Expenses', String(summary.expenseCount)],
    ['Avg per member', rs(summary.perPersonPaisa)],
    ['Largest expense', summary.largest ? rs(summary.largest.amountPaisa) : '–', summary.largest?.description]
  ];
  return (
    <div className="stat-grid">
      {cards.map(([label, value, sub]) => (
        <div className="stat" key={label}>
          <span className="stat-label">{label}</span>
          <strong className="stat-value mono">{value}</strong>
          {sub && <span className="stat-sub">{sub}</span>}
        </div>
      ))}
    </div>
  );
}

export function BudgetBar({ summary }) {
  if (!summary.budgetPaisa) {
    return <p className="muted">No budget target set. An Owner or Admin can configure one in Members &amp; Settings.</p>;
  }
  const pct = summary.budgetUsedPercent;
  const state = pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok';
  return (
    <div>
      <div className="bar" role="progressbar" aria-valuenow={Math.min(pct, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
        <div className={`bar-fill bar-${state}`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <p className="muted">
        <span className="mono">{rs(summary.totalPaisa)}</span> spent of <span className="mono">{rs(summary.budgetPaisa)}</span> target ({pct}%)
        {pct > 100
          ? ` · over budget by ${rs(summary.totalPaisa - summary.budgetPaisa)}`
          : ` · ${rs(summary.budgetPaisa - summary.totalPaisa)} remaining`}
      </p>
    </div>
  );
}

export function CategoryBars({ summary }) {
  if (summary.byCategory.length === 0) return <p className="muted">No expenses recorded yet.</p>;
  const data = summary.byCategory.map(c => ({ name: c.category, value: Math.round(c.totalPaisa / 100), paisa: c.totalPaisa }));
  return (
    <div className="chart-split">
      <div style={{ width: '100%', height: 220 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={3}>
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip formatter={v => rs(v * 100)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="legend-list">
        {data.map((d, i) => (
          <li key={d.name}>
            <span className="legend-dot" style={{ background: COLORS[i % COLORS.length] }} />
            <span>{d.name}</span>
            <strong className="mono">{rs(d.paisa)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DailyBars({ summary }) {
  if (summary.byDay.length === 0) return <p className="muted">No daily spending history yet.</p>;
  const data = summary.byDay.map(d => ({ date: d.date.slice(5), rupees: Math.round(d.totalPaisa / 100) }));
  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer>
        <BarChart data={data}>
          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} />
          <Tooltip formatter={v => rs(v * 100)} />
          <Bar dataKey="rupees" fill="#0d9488" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
