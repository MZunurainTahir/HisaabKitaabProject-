import { rs } from './money.js';

/** Quotes a CSV cell and neutralises spreadsheet formula injection. */
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const nameOf = (trip, id) => trip.members.find(m => m.id === id)?.name ?? 'Unknown';

export function expensesCsv(trip, expenses) {
  const header = ['Date', 'Description', 'Category', 'Paid by', 'Amount (PKR)', ...trip.members.map(m => `Share: ${m.name}`)];
  const rows = [...expenses].sort((a, b) => a.date.localeCompare(b.date)).map(e => [
    e.date, e.description, e.category, nameOf(trip, e.paidBy), (e.amountPaisa / 100).toFixed(2),
    ...trip.members.map(m => ((e.shares.find(s => s.member === m.id)?.paisa ?? 0) / 100).toFixed(2))
  ]);
  return [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

export function settleMessage(trip, summary) {
  const lines = summary.debts.map(d => `• ${nameOf(trip, d.from)} pays ${nameOf(trip, d.to)} ${rs(d.amount)}`);
  return [`*${trip.title}* – Hisaab`, `Total spent: ${rs(summary.totalPaisa)}`, '', ...(lines.length ? lines : ['All settled ✅'])].join('\n');
}
