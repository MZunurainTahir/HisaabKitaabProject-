import crypto from 'node:crypto';

import { RATES } from '../lib/money.js';

const newId = () => crypto.randomUUID();
const newInviteCode = () => crypto.randomBytes(6).toString('base64url');
const clone = o => structuredClone(o);

/**
 * In-memory repository matching the exact interface of postgres.js.
 * Used by fast unit/API contract tests and database-free local demos.
 */
export function createMemoryRepo() {
  const users = [];
  const groups = [];
  const expenses = [];
  const settlements = [];
  const activity = [];
  const history = [];
  const usedNonces = new Map();
  const strip = o => (o ? clone(o) : null);

  return {
    kind: 'memory',

    /* ─── Users ─── */
    async createUser({ email, username = null, firstName, lastName, displayName, dob, passwordHash, defaultCurrency = 'PKR', theme = 'light' }) {
      const normalized = email.toLowerCase();
      if (users.some(u => u.email === normalized)) {
        const e = new Error('An account with this email already exists.');
        e.code = 'DUPLICATE';
        throw e;
      }
      const u = {
        id: newId(),
        email: normalized,
        username: username ? username.toLowerCase() : null,
        firstName,
        lastName,
        displayName,
        dob,
        avatarUrl: null,
        defaultCurrency,
        theme,
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        termsAcceptedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date()
      };
      users.push(u);
      return strip(u);
    },

    async findUserByEmail(email) {
      return strip(users.find(u => u.email === String(email).trim().toLowerCase()));
    },

    async findUserById(id) {
      return strip(users.find(u => u.id === id));
    },

    async updateUser(id, patch) {
      const u = users.find(x => x.id === id);
      if (!u) return null;
      Object.assign(u, clone(patch), { updatedAt: new Date() });
      return strip(u);
    },

    async recordFailedLogin(userId, maxAttempts = 5, lockMinutes = 15) {
      const u = users.find(x => x.id === userId);
      if (!u) return null;
      u.failedLoginAttempts = (u.failedLoginAttempts || 0) + 1;
      if (u.failedLoginAttempts >= maxAttempts) {
        u.lockedUntil = new Date(Date.now() + lockMinutes * 60_000);
      }
      return strip(u);
    },

    async resetLoginAttempts(userId) {
      const u = users.find(x => x.id === userId);
      if (u) {
        u.failedLoginAttempts = 0;
        u.lockedUntil = null;
      }
    },

    /* ─── Groups & Members ─── */
    async createGroup({ title, description = '', category = 'Trips', currency = 'PKR', budgetPaisa = 0, createdBy, members }) {
      const g = {
        id: newId(),
        title,
        description,
        category,
        currency,
        budgetPaisa,
        inviteCode: newInviteCode(),
        archivedAt: null,
        createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
        members: members.map(m => ({
          id: newId(),
          name: m.name,
          email: m.email || null,
          userId: m.userId ?? null,
          role: m.role
        }))
      };
      groups.push(g);
      return strip(g);
    },

    async getGroup(id) {
      return strip(groups.find(g => g.id === id));
    },

    async getGroupByInviteCode(code) {
      return strip(groups.find(g => g.inviteCode === code));
    },

    async listGroupsForUser(userId) {
      return groups
        .filter(g => g.members.some(m => m.userId === userId))
        .sort((a, b) => (!!a.archivedAt - !!b.archivedAt) || (b.createdAt - a.createdAt))
        .map(clone);
    },

    async updateGroup(id, patch) {
      const g = groups.find(x => x.id === id);
      if (!g) return null;
      Object.assign(g, clone(patch), { updatedAt: new Date() });
      return strip(g);
    },

    async addGroupMember(groupId, { name, email = null, userId = null, role = 'MEMBER' }) {
      const g = groups.find(x => x.id === groupId);
      if (!g) return null;
      const m = { id: newId(), name, email, userId, role };
      g.members.push(m);
      return strip(m);
    },

    async updateGroupMember(groupId, memberId, patch) {
      const g = groups.find(x => x.id === groupId);
      if (!g) return null;
      const m = g.members.find(x => x.id === memberId);
      if (!m) return null;
      Object.assign(m, clone(patch));
      return strip(g);
    },

    async removeGroupMember(groupId, memberId) {
      const g = groups.find(x => x.id === groupId);
      if (!g) return null;
      g.members = g.members.filter(x => x.id !== memberId);
      return strip(g);
    },

    async deleteGroup(id) {
      const i = groups.findIndex(g => g.id === id);
      if (i >= 0) groups.splice(i, 1);
      for (const arr of [expenses, settlements, activity]) {
        for (let k = arr.length - 1; k >= 0; k--) {
          if (arr[k].groupId === id) arr.splice(k, 1);
        }
      }
    },

    /* ─── Exchange Rates ─── */
    async getExchangeRates() {
      return { ...RATES };
    },

    /* ─── Expenses ─── */
    async createExpense(e) {
      const doc = {
        edited: false,
        note: '',
        receiptUrl: null,
        deletedAt: null,
        ...clone(e),
        fxRate: e.fxRate ?? Number((e.amountPaisa / e.originalPaisa).toFixed(4)),
        id: newId(),
        createdAt: new Date(),
        updatedAt: new Date()
      };
      expenses.push(doc);
      return strip(doc);
    },

    async getExpense(groupId, id) {
      return strip(expenses.find(e => e.id === id && e.groupId === groupId));
    },

    async listExpenses(groupId, f = {}) {
      const q = f.q ? f.q.toLowerCase() : null;
      const minPaisa = f.minAmount != null && Number.isFinite(f.minAmount) ? Math.round(f.minAmount * 100) : null;
      const maxPaisa = f.maxAmount != null && Number.isFinite(f.maxAmount) ? Math.round(f.maxAmount * 100) : null;

      const list = expenses.filter(e => e.groupId === groupId
        && (f.status === 'deleted' ? !!e.deletedAt : (f.includeDeleted || !e.deletedAt))
        && (!f.category || e.category === f.category)
        && (!f.payer || e.paidBy === f.payer)
        && (!f.from || e.date >= f.from)
        && (!f.to || e.date <= f.to)
        && (minPaisa == null || e.amountPaisa >= minPaisa)
        && (maxPaisa == null || e.amountPaisa <= maxPaisa)
        && (!q || e.description.toLowerCase().includes(q) || e.note.toLowerCase().includes(q)));

      const cmp = {
        date_desc: (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
        date_asc: (a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt,
        amount_desc: (a, b) => b.amountPaisa - a.amountPaisa,
        amount_asc: (a, b) => a.amountPaisa - b.amountPaisa
      }[f.sort || 'date_desc'];

      list.sort(cmp);

      if (f.paginate) {
        const page = Math.max(1, Number(f.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(f.limit) || 20));
        const total = list.length;
        const start = (page - 1) * limit;
        return {
          items: list.slice(start, start + limit).map(clone),
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit))
        };
      }

      return list.map(clone);
    },

    async listExpensesForGroups(groupIds) {
      const set = new Set(groupIds);
      return expenses
        .filter(e => set.has(e.groupId) && !e.deletedAt)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
        .map(clone);
    },

    async updateExpense(groupId, id, patch) {
      const e = expenses.find(x => x.id === id && x.groupId === groupId);
      if (!e) return null;
      const { description, amountPaisa, currency, category, date, deletedAt } = e;
      history.push({
        expenseId: id,
        changedBy: patch.updatedBy ?? null,
        changedAt: new Date(),
        old: { description, amountPaisa, currency, category, date, deleted: !!deletedAt }
      });
      Object.assign(e, clone(patch), { updatedAt: new Date() });
      return strip(e);
    },

    async listExpenseHistory(expenseId) {
      return history
        .filter(h => h.expenseId === expenseId)
        .reverse()
        .map(({ expenseId: _id, ...h }) => clone(h));
    },

    async purgeDeletedExpensesForMember(groupId, memberId) {
      for (let k = expenses.length - 1; k >= 0; k--) {
        const e = expenses[k];
        if (e.groupId === groupId && e.deletedAt && (e.paidBy === memberId || e.shares.some(s => s.member === memberId))) {
          expenses.splice(k, 1);
        }
      }
    },

    /* ─── Settlements ─── */
    async createSettlement(s) {
      const doc = { status: 'pending', note: '', resolvedBy: null, resolvedAt: null, ...clone(s), id: newId(), createdAt: new Date() };
      settlements.push(doc);
      return strip(doc);
    },

    async getSettlement(groupId, id) {
      return strip(settlements.find(s => s.id === id && s.groupId === groupId));
    },

    async listSettlements(groupId) {
      return settlements.filter(s => s.groupId === groupId).sort((a, b) => b.createdAt - a.createdAt).map(clone);
    },

    async listSettlementsForGroups(groupIds) {
      const set = new Set(groupIds);
      return settlements.filter(s => set.has(s.groupId)).sort((a, b) => b.createdAt - a.createdAt).map(clone);
    },

    async updateSettlement(groupId, id, patch) {
      const s = settlements.find(x => x.id === id && x.groupId === groupId);
      if (!s) return null;
      Object.assign(s, clone(patch));
      return strip(s);
    },

    /* ─── Activity ─── */
    async addActivity(a) {
      activity.push({ action: 'info', ...clone(a), id: newId(), createdAt: new Date() });
    },

    async listActivity(groupId, limit = 60) {
      return activity
        .filter(a => a.groupId === groupId)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit)
        .map(clone);
    },

    async listActivityForGroups(groupIds, limit = 40) {
      const set = new Set(groupIds);
      return activity
        .filter(a => set.has(a.groupId))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, limit)
        .map(clone);
    },

    async clearActivity(groupId) {
      for (let k = activity.length - 1; k >= 0; k--) {
        if (activity[k].groupId === groupId) activity.splice(k, 1);
      }
    },

    /* ─── CAPTCHA Single-Use Nonces ─── */
    async consumeCaptchaNonce(nonce, expiresAt) {
      const now = Date.now();
      for (const [k, exp] of usedNonces.entries()) {
        if (exp < now) usedNonces.delete(k);
      }
      if (usedNonces.has(nonce)) return false;
      usedNonces.set(nonce, new Date(expiresAt).getTime());
      return true;
    },

    async close() {}
  };
}
