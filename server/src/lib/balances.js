/**
 * Balance maths. Everything is integer paisa, and by construction the sum of all
 * net balances is exactly zero (the "zero-sum invariant" tested in test/balances.test.js).
 */

/** Greedy debt simplification: repeatedly match the biggest debtor with the biggest creditor. */
export function simplifyDebts(net) {
  const debtors = [];
  const creditors = [];
  for (const [id, v] of Object.entries(net)) {
    if (v < 0) debtors.push({ id, amt: -v });
    else if (v > 0) creditors.push({ id, amt: v });
  }
  debtors.sort((a, b) => b.amt - a.amt);
  creditors.sort((a, b) => b.amt - a.amt);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    out.push({ from: debtors[i].id, to: creditors[j].id, amount: pay });
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt === 0) i++;
    if (creditors[j].amt === 0) j++;
  }
  return out;
}

/**
 * @param trip        { members:[{id,name}], budgetPaisa }
 * @param expenses    live (not deleted) expenses
 * @param settlements all settlements; only status === 'confirmed' ones move money
 */
export function buildSummary(trip, expenses, settlements) {
  const members = trip.members.map(m => ({ id: m.id, name: m.name, paid: 0, owed: 0, sent: 0, received: 0, net: 0 }));
  const byId = new Map(members.map(m => [m.id, m]));
  const categories = new Map();
  const days = new Map();
  let total = 0;
  let largest = null;

  for (const e of expenses) {
    total += e.amountPaisa;
    byId.get(e.paidBy).paid += e.amountPaisa;
    for (const s of e.shares) byId.get(s.member).owed += s.paisa;
    categories.set(e.category, (categories.get(e.category) || 0) + e.amountPaisa);
    days.set(e.date, (days.get(e.date) || 0) + e.amountPaisa);
    if (!largest || e.amountPaisa > largest.amountPaisa) largest = { id: e.id, description: e.description, amountPaisa: e.amountPaisa };
  }
  let pending = 0;
  for (const s of settlements) {
    if (s.status === 'pending') pending++;
    if (s.status !== 'confirmed') continue;
    byId.get(s.from).sent += s.amountPaisa;
    byId.get(s.to).received += s.amountPaisa;
  }
  for (const m of members) m.net = m.paid - m.owed + m.sent - m.received;

  const net = Object.fromEntries(members.map(m => [m.id, m.net]));
  const budget = trip.budgetPaisa || 0;
  return {
    totalPaisa: total,
    expenseCount: expenses.length,
    perPersonPaisa: members.length ? Math.round(total / members.length) : 0,
    largest,
    budgetPaisa: budget,
    budgetUsedPercent: budget > 0 ? Math.round(total * 100 / budget) : null,
    pendingSettlements: pending,
    members,
    debts: simplifyDebts(net),
    byCategory: [...categories].map(([category, totalPaisa]) => ({ category, totalPaisa })).sort((a, b) => b.totalPaisa - a.totalPaisa),
    byDay: [...days].map(([date, totalPaisa]) => ({ date, totalPaisa })).sort((a, b) => a.date.localeCompare(b.date))
  };
}
