import { rs } from './money.js';

/** Quotes a CSV cell and neutralises spreadsheet formula injection (=, +, -, @, tab, CR). */
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const nameOf = (group, id) => group.members.find(m => m.id === id)?.name ?? 'Unknown';

export function expensesCsv(group, expenses) {
  const header = ['Date', 'Description', 'Category', 'Paid by', 'Split Mode', 'Amount (PKR)', 'Note', ...group.members.map(m => `Share: ${m.name}`)];
  const rows = [...expenses].sort((a, b) => String(a.date).localeCompare(String(b.date))).map(e => [
    e.date,
    e.description,
    e.category,
    nameOf(group, e.paidBy),
    e.splitMode,
    (e.amountPaisa / 100).toFixed(2),
    e.note || '',
    ...group.members.map(m => ((e.shares.find(s => s.member === m.id)?.paisa ?? 0) / 100).toFixed(2))
  ]);
  return [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
}

export function settleMessage(group, summary) {
  const lines = summary.debts.map(d => `• ${nameOf(group, d.from)} pays ${nameOf(group, d.to)} ${rs(d.amount)}`);
  return [`*${group.title}* – HisaabKitab`, `Total spent: ${rs(summary.totalPaisa)}`, '', ...(lines.length ? lines : ['All settled'])].join('\n');
}
