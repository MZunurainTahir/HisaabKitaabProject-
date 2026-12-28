/**
 * Balance & Executive Dashboard maths.
 * All amounts are stored and computed in integer paisa/cents so zero-sum invariants hold strictly.
 */

/** Greedy minimum-cash-flow debt simplification: match biggest debtor with biggest creditor. */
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
 * Computes summary metrics, member net balances, simplified debts, and category/daily breakdowns for one group.
 */
export function buildSummary(group, expenses, settlements) {
  const members = group.members.map(m => ({ id: m.id, name: m.name, role: m.role, paid: 0, owed: 0, sent: 0, received: 0, net: 0 }));
  const byId = new Map(members.map(m => [m.id, m]));
  const categories = new Map();
  const days = new Map();
  let total = 0;
  let largest = null;

  for (const e of expenses) {
    if (e.deletedAt) continue;
    total += e.amountPaisa;
    if (byId.has(e.paidBy)) byId.get(e.paidBy).paid += e.amountPaisa;
    for (const s of e.shares) {
      if (byId.has(s.member)) byId.get(s.member).owed += s.paisa;
    }
    categories.set(e.category, (categories.get(e.category) || 0) + e.amountPaisa);
    days.set(e.date, (days.get(e.date) || 0) + e.amountPaisa);
    if (!largest || e.amountPaisa > largest.amountPaisa) {
      largest = { id: e.id, description: e.description, amountPaisa: e.amountPaisa };
    }
  }

  let pending = 0;
  for (const s of settlements) {
    if (s.status === 'pending') pending++;
    if (s.status !== 'confirmed') continue;
    if (byId.has(s.from)) byId.get(s.from).sent += s.amountPaisa;
    if (byId.has(s.to)) byId.get(s.to).received += s.amountPaisa;
  }

  for (const m of members) m.net = m.paid - m.owed + m.sent - m.received;

  const net = Object.fromEntries(members.map(m => [m.id, m.net]));
  const budget = group.budgetPaisa || 0;
  return {
    totalPaisa: total,
    expenseCount: expenses.filter(e => !e.deletedAt).length,
    perPersonPaisa: members.length ? Math.round(total / members.length) : 0,
    largest,
    budgetPaisa: budget,
    budgetUsedPercent: budget > 0 ? Math.round((total * 100) / budget) : null,
    pendingSettlements: pending,
    members,
    debts: simplifyDebts(net),
    byCategory: [...categories].map(([category, totalPaisa]) => ({ category, totalPaisa })).sort((a, b) => b.totalPaisa - a.totalPaisa),
    byDay: [...days].map(([date, totalPaisa]) => ({ date, totalPaisa })).sort((a, b) => a.date.localeCompare(b.date))
  };
}

/**
 * Computes Executive Dashboard KPIs and charts across all of a user's groups.
 */
export function buildExecutiveDashboard(userId, groups, expensesByGroup, settlementsByGroup, activityList) {
  let totalYouOwePaisa = 0;
  let totalYouAreOwedPaisa = 0;
  let monthlySpendPaisa = 0;
  let totalSpendPaisa = 0;
  let pendingSettlementsCount = 0;

  const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
  const categoryMap = new Map();
  const monthlyMap = new Map();
  const groupBreakdown = [];

  for (const g of groups) {
    const expenses = (expensesByGroup.get(g.id) || []).filter(e => !e.deletedAt);
    const settlements = settlementsByGroup.get(g.id) || [];
    const summary = buildSummary(g, expenses, settlements);
    const me = g.members.find(m => m.userId === userId);
    const myMemberSummary = me ? summary.members.find(m => m.id === me.id) : null;
    const myNet = myMemberSummary?.net ?? 0;

    if (myNet < 0) totalYouOwePaisa += -myNet;
    else if (myNet > 0) totalYouAreOwedPaisa += myNet;
    pendingSettlementsCount += summary.pendingSettlements;

    let groupMonthly = 0;
    for (const e of expenses) {
      totalSpendPaisa += e.amountPaisa;
      const myShare = me ? (e.shares.find(s => s.member === me.id)?.paisa ?? 0) : e.amountPaisa;
      const monthKey = String(e.date).slice(0, 7);
      monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + e.amountPaisa);
      categoryMap.set(e.category, (categoryMap.get(e.category) || 0) + e.amountPaisa);
      if (monthKey === currentMonth) {
        monthlySpendPaisa += myShare;
        groupMonthly += e.amountPaisa;
      }
    }

    groupBreakdown.push({
      groupId: g.id,
      title: g.title,
      category: g.category,
      archivedAt: g.archivedAt,
      memberCount: g.members.length,
      totalPaisa: summary.totalPaisa,
      myNetPaisa: myNet,
      monthlyPaisa: groupMonthly,
      pendingSettlements: summary.pendingSettlements
    });
  }

  return {
    kpis: {
      totalYouOwePaisa,
      totalYouAreOwedPaisa,
      netBalancePaisa: totalYouAreOwedPaisa - totalYouOwePaisa,
      monthlySpendPaisa,
      totalGroupSpendPaisa: totalSpendPaisa,
      activeGroupsCount: groups.filter(g => !g.archivedAt).length,
      pendingSettlementsCount
    },
    spendingByCategory: [...categoryMap]
      .map(([category, totalPaisa]) => ({ category, totalPaisa }))
      .sort((a, b) => b.totalPaisa - a.totalPaisa),
    monthlyTrend: [...monthlyMap]
      .map(([month, totalPaisa]) => ({ month, totalPaisa }))
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6),
    groupBreakdown,
    recentActivity: activityList.slice(0, 25)
  };
}
