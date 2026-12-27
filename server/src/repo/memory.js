import crypto from 'node:crypto';

/**
 * In-memory repository. Used by the fast API tests and by `npm run dev:memory`
 * (a database-free demo). It implements exactly the same interface as mongo.js;
 * test/contract.js runs the same tests against both.
 */
const newId = () => crypto.randomBytes(12).toString('hex');
const clone = o => structuredClone(o);

export function createMemoryRepo() {
  const users = [];
  const trips = [];
  const expenses = [];
  const settlements = [];
  const activity = [];
  const strip = o => (o ? clone(o) : null);

  return {
    kind: 'memory',

    /* users */
    async createUser({ username, displayName, passwordHash }) {
      if (users.some(u => u.username === username)) {
        const e = new Error('duplicate username');
        e.code = 'DUPLICATE';
        throw e;
      }
      const u = { id: newId(), username, displayName, passwordHash, createdAt: new Date() };
      users.push(u);
      return strip(u);
    },
    async findUserByUsername(username) { return strip(users.find(u => u.username === username)); },
    async findUserById(id) { return strip(users.find(u => u.id === id)); },

    /* trips (members are embedded, like the members table folded into the trip document) */
    async createTrip({ title, budgetPaisa = 0, createdBy, members }) {
      const t = {
        id: newId(), title, budgetPaisa, createdBy, createdAt: new Date(),
        members: members.map(m => ({ id: newId(), name: m.name, userId: m.userId ?? null, role: m.role }))
      };
      trips.push(t);
      return strip(t);
    },
    async getTrip(id) { return strip(trips.find(t => t.id === id)); },
    async listTripsForUser(userId) {
      return trips.filter(t => t.members.some(m => m.userId === userId)).sort((a, b) => b.createdAt - a.createdAt).map(clone);
    },
    async updateTrip(id, patch) {
      const t = trips.find(x => x.id === id);
      if (!t) return null;
      if (patch.members) patch = { ...patch, members: patch.members.map(m => ({ ...m, id: m.id || newId() })) };
      Object.assign(t, clone(patch));
      return strip(t);
    },
    async deleteTrip(id) {
      const i = trips.findIndex(t => t.id === id);
      if (i >= 0) trips.splice(i, 1);
      for (const arr of [expenses, settlements, activity]) {
        for (let k = arr.length - 1; k >= 0; k--) if (arr[k].tripId === id) arr.splice(k, 1);
      }
    },
    async clearTripData(tripId) {
      for (const arr of [expenses, settlements, activity]) {
        for (let k = arr.length - 1; k >= 0; k--) if (arr[k].tripId === tripId) arr.splice(k, 1);
      }
    },

    /* expenses */
    async createExpense(e) {
      const doc = { edited: false, note: '', deletedAt: null, ...clone(e), id: newId(), createdAt: new Date() };
      expenses.push(doc);
      return strip(doc);
    },
    async getExpense(tripId, id) { return strip(expenses.find(e => e.id === id && e.tripId === tripId)); },
    async listExpenses(tripId, f = {}) {
      const q = f.q ? f.q.toLowerCase() : null;
      let list = expenses.filter(e => e.tripId === tripId
        && (f.includeDeleted || !e.deletedAt)
        && (!f.category || e.category === f.category)
        && (!f.payer || e.paidBy === f.payer)
        && (!f.from || e.date >= f.from)
        && (!f.to || e.date <= f.to)
        && (!q || e.description.toLowerCase().includes(q) || e.note.toLowerCase().includes(q)));
      const cmp = {
        date_desc: (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
        date_asc: (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt,
        amount_desc: (a, b) => b.amountPaisa - a.amountPaisa,
        amount_asc: (a, b) => a.amountPaisa - b.amountPaisa
      }[f.sort || 'date_desc'];
      return list.sort(cmp).map(clone);
    },
    async updateExpense(tripId, id, patch) {
      const e = expenses.find(x => x.id === id && x.tripId === tripId);
      if (!e) return null;
      Object.assign(e, clone(patch));
      return strip(e);
    },
    async topExpenses(tripId) {
      const list = await this.listExpenses(tripId);
      return list.sort((a, b) => b.amountPaisa - a.amountPaisa).slice(0, 5);
    },
    async categoryTotals(tripId) {
      const totals = {};
      for (const e of await this.listExpenses(tripId)) totals[e.category] = (totals[e.category] || 0) + e.amountPaisa;
      return totals;
    },
    async purgeDeletedExpensesForMember(tripId, memberId) {
      for (let k = expenses.length - 1; k >= 0; k--) {
        const e = expenses[k];
        if (e.tripId === tripId && e.deletedAt && (e.paidBy === memberId || e.shares.some(s => s.member === memberId))) expenses.splice(k, 1);
      }
    },

    /* settlements */
    async createSettlement(s) {
      const doc = { status: 'pending', resolvedBy: null, resolvedAt: null, ...clone(s), id: newId(), createdAt: new Date() };
      settlements.push(doc);
      return strip(doc);
    },
    async getSettlement(tripId, id) { return strip(settlements.find(s => s.id === id && s.tripId === tripId)); },
    async listSettlements(tripId) { return settlements.filter(s => s.tripId === tripId).sort((a, b) => b.createdAt - a.createdAt).map(clone); },
    async updateSettlement(tripId, id, patch) {
      const s = settlements.find(x => x.id === id && x.tripId === tripId);
      if (!s) return null;
      Object.assign(s, clone(patch));
      return strip(s);
    },

    /* activity log */
    async addActivity(a) { activity.push({ ...clone(a), id: newId(), createdAt: new Date() }); },
    async listActivity(tripId, limit = 60) {
      return activity.filter(a => a.tripId === tripId).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit).map(clone);
    },
    async clearActivity(tripId) {
      for (let k = activity.length - 1; k >= 0; k--) if (activity[k].tripId === tripId) activity.splice(k, 1);
    },

    async close() {}
  };
}
