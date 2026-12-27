import mongoose from 'mongoose';
import { Activity, Expense, Settlement, Trip, User } from './models.js';

/** Mongoose-backed repository (same interface as memory.js). */

const s = v => (v == null ? v : String(v));

const toUser = d => d && { id: s(d._id), username: d.username, displayName: d.displayName, passwordHash: d.passwordHash, createdAt: d.createdAt };
const toTrip = d => d && {
  id: s(d._id), title: d.title, budgetPaisa: d.budgetPaisa ?? 0, createdBy: s(d.createdBy), createdAt: d.createdAt,
  members: d.members.map(m => ({ id: s(m._id), name: m.name, userId: s(m.userId) ?? null, role: m.role }))
};
const toExpense = d => d && {
  id: s(d._id), tripId: s(d.tripId), description: d.description, amountPaisa: d.amountPaisa, currency: d.currency,
  originalPaisa: d.originalPaisa, paidBy: s(d.paidBy), date: d.date, category: d.category, splitMode: d.splitMode,
  shares: d.shares.map(x => ({ member: s(x.member), paisa: x.paisa })), note: d.note || '', edited: !!d.edited,
  createdBy: s(d.createdBy), deletedAt: d.deletedAt ?? null, createdAt: d.createdAt
};
const toSettlement = d => d && {
  id: s(d._id), tripId: s(d.tripId), from: s(d.from), to: s(d.to), amountPaisa: d.amountPaisa, status: d.status,
  createdBy: s(d.createdBy), resolvedBy: s(d.resolvedBy) ?? null, resolvedAt: d.resolvedAt ?? null, createdAt: d.createdAt
};
const toActivity = d => d && { id: s(d._id), tripId: s(d.tripId), userId: s(d.userId) ?? null, message: d.message, createdAt: d.createdAt };

const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const validId = id => mongoose.isValidObjectId(id) && /^[a-f0-9]{24}$/i.test(String(id));

export function createMongoRepo() {
  return {
    kind: 'mongo',

    /* users */
    async createUser({ username, displayName, passwordHash }) {
      try {
        return toUser((await User.create({ username, displayName, passwordHash })).toObject());
      } catch (err) {
        if (err.code === 11000) { err.code = 'DUPLICATE'; }
        throw err;
      }
    },
    async findUserByUsername(username) { return toUser(await User.findOne({ username }).lean()); },
    async findUserById(id) { return validId(id) ? toUser(await User.findById(id).lean()) : null; },

    /* trips */
    async createTrip({ title, budgetPaisa = 0, createdBy, members }) {
      const doc = await Trip.create({ title, budgetPaisa, createdBy, members });
      return toTrip(doc.toObject());
    },
    async getTrip(id) { return validId(id) ? toTrip(await Trip.findById(id).lean()) : null; },
    async listTripsForUser(userId) {
      return (await Trip.find({ 'members.userId': userId }).sort({ createdAt: -1 }).lean()).map(toTrip);
    },
    async updateTrip(id, patch) {
      // runValidators makes the schema rules (e.g. "at least one leader") apply to updates too
      if (patch.members) {
        patch = { ...patch, members: patch.members.map(m => ({ ...(m.id && { _id: m.id }), name: m.name, userId: m.userId ?? null, role: m.role })) };
      }
      const doc = await Trip.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true }).lean();
      return toTrip(doc);
    },
    async deleteTrip(id) {
      await Promise.all([
        Trip.deleteOne({ _id: id }), Expense.deleteMany({ tripId: id }),
        Settlement.deleteMany({ tripId: id }), Activity.deleteMany({ tripId: id })
      ]);
    },
    async clearTripData(tripId) {
      await Promise.all([Expense.deleteMany({ tripId }), Settlement.deleteMany({ tripId }), Activity.deleteMany({ tripId })]);
    },

    /* expenses */
    async createExpense(e) {
      const { tripId, ...rest } = e;
      return toExpense((await Expense.create({ tripId, ...rest })).toObject());
    },
    async getExpense(tripId, id) { return validId(id) ? toExpense(await Expense.findOne({ _id: id, tripId }).lean()) : null; },
    async listExpenses(tripId, f = {}) {
      const query = { tripId };
      if (!f.includeDeleted) query.deletedAt = null;
      if (f.category) query.category = f.category;
      if (f.payer) query.paidBy = f.payer;
      if (f.from || f.to) query.date = { ...(f.from && { $gte: f.from }), ...(f.to && { $lte: f.to }) };
      if (f.q) {
        const rx = new RegExp(escapeRegex(f.q), 'i'); // escaped, so user input can never inject a pattern
        query.$or = [{ description: rx }, { note: rx }];
      }
      const sort = {
        date_desc: { date: -1, createdAt: -1 }, date_asc: { date: 1, createdAt: 1 },
        amount_desc: { amountPaisa: -1 }, amount_asc: { amountPaisa: 1 }
      }[f.sort || 'date_desc'];
      return (await Expense.find(query).sort(sort).lean()).map(toExpense);
    },
    async topExpenses(tripId) {
      const list = await Expense.find({ tripId, deletedAt: null }).sort({ amountPaisa: -1 }).limit(5).lean();
      return list.map(toExpense);
    },
    async categoryTotals(tripId) {
      const totals = {};
      for (const e of await this.listExpenses(tripId)) totals[e.category] = (totals[e.category] || 0) + e.amountPaisa;
      return totals;
    },
    async updateExpense(tripId, id, patch) {
      if (!validId(id)) return null;
      const doc = await Expense.findOneAndUpdate({ _id: id, tripId }, { $set: patch }, { new: true, runValidators: false }).lean();
      return toExpense(doc);
    },
    async purgeDeletedExpensesForMember(tripId, memberId) {
      await Expense.deleteMany({ tripId, deletedAt: { $ne: null }, $or: [{ paidBy: memberId }, { 'shares.member': memberId }] });
    },

    /* settlements */
    async createSettlement(sdoc) { return toSettlement((await Settlement.create(sdoc)).toObject()); },
    async getSettlement(tripId, id) { return validId(id) ? toSettlement(await Settlement.findOne({ _id: id, tripId }).lean()) : null; },
    async listSettlements(tripId) { return (await Settlement.find({ tripId }).sort({ createdAt: -1 }).lean()).map(toSettlement); },
    async updateSettlement(tripId, id, patch) {
      if (!validId(id)) return null;
      return toSettlement(await Settlement.findOneAndUpdate({ _id: id, tripId }, { $set: patch }, { new: true }).lean());
    },

    /* activity */
    async addActivity(a) { await Activity.create(a); },
    async listActivity(tripId, limit = 60) { return (await Activity.find({ tripId }).sort({ createdAt: -1, _id: -1 }).limit(limit).lean()).map(toActivity); },
    async clearActivity(tripId) { await Activity.deleteMany({ tripId }); },

    async close() { await mongoose.disconnect(); }
  };
}

export async function connectMongo(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([User.init(), Trip.init(), Expense.init(), Settlement.init(), Activity.init()]); // build indexes
}
