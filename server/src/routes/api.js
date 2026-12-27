import bcrypt from 'bcryptjs';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { ApiError, badRequest, conflict, forbidden, invalid, notFound } from '../errors.js';
import { buildSummary } from '../lib/balances.js';
import { createDemoTrip } from '../lib/demo.js';
import { buildExpense } from '../lib/expenses.js';
import { MAX_RUPEES, rs, toPaisa } from '../lib/money.js';
import { can, findMember } from '../lib/permissions.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { expensesCsv, settleMessage } from '../lib/report.js';
import * as S from '../schemas.js';

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'()_-]{1,19}$/u;
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.3Yk3b6mG7Q8l8H8o7pQ5oH0k0Y4e'; // makes login timing equal for unknown users
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ID = /^[a-f0-9]{24}$/i;

export function buildApiRouter({ repo, config }) {
  const router = express.Router();
  const auth = requireAuth(config);

  /* ------------------------------ helpers ------------------------------ */
  const nameOf = (trip, memberId) => trip.members.find(m => m.id === memberId)?.name ?? 'Unknown';
  const log = (trip, user, message) => repo.addActivity({ tripId: trip.id, userId: user.id, message: message.slice(0, 200) });

  const publicTrip = (trip, userId) => {
    const me = findMember(trip, userId);
    return {
      id: trip.id, title: trip.title, budgetPaisa: trip.budgetPaisa, myRole: me?.role ?? null, myMemberId: me?.id ?? null,
      members: trip.members.map(m => ({ id: m.id, name: m.name, role: m.role, hasAccount: !!m.userId, isMe: m.userId === userId }))
    };
  };
  const publicExpense = (e, trip, user) => {
    const me = findMember(trip, user.id);
    return {
      id: e.id, description: e.description, amountPaisa: e.amountPaisa, currency: e.currency, originalPaisa: e.originalPaisa,
      paidBy: e.paidBy, date: e.date, category: e.category, splitMode: e.splitMode, shares: e.shares, note: e.note, edited: e.edited,
      createdByMe: e.createdBy === user.id, canModify: can(me, 'expense:modify', { createdBy: e.createdBy }, user.id)
    };
  };
  const publicSettlement = (s, trip, user) => {
    const me = findMember(trip, user.id);
    return {
      id: s.id, from: s.from, to: s.to, amountPaisa: s.amountPaisa, status: s.status, createdAt: s.createdAt, resolvedAt: s.resolvedAt,
      canResolve: s.status === 'pending' && can(me, 'settlement:resolve', { toMember: s.to })
    };
  };
  const parseBudget = raw => (raw === undefined || raw === '' || raw === null || raw === 0 || raw === '0' ? 0 : toPaisa(raw, 'Budget', { allowZero: true }));

  /** Loads :tripId and the caller's membership. Non-members get 404 so trips cannot be discovered. */
  const loadTrip = wrap(async (req, _res, next) => {
    if (!ID.test(req.params.tripId)) throw badRequest('Invalid trip id.', 'bad_id');
    const trip = await repo.getTrip(req.params.tripId);
    const me = trip && findMember(trip, req.user.id);
    if (!trip || !me) throw notFound('Trip not found.');
    req.trip = trip;
    req.me = me;
    next();
  });
  const need = (action, resourceFn) => (req, _res, next) => {
    const resource = resourceFn ? resourceFn(req) : {};
    if (!can(req.me, action, resource, req.user.id)) {
      return next(forbidden(req.me.role === 'viewer' ? 'Viewers have read-only access to this trip.' : 'Your role does not allow this action.'));
    }
    next();
  };

  /* ------------------------------ health + docs ------------------------------ */
  router.get('/health', (_req, res) => res.json({ status: 'ok', store: repo.kind, time: new Date().toISOString() }));
  router.get('/docs', (_req, res) => res.json({ name: 'HisaabKitab API', version: '3.0.0', endpoints: ENDPOINTS }));

  /* ------------------------------ auth ------------------------------ */
  const authLimiter = config.rateLimit
    ? rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'rate_limited', message: 'Too many attempts. Try again in a few minutes.' } } })
    : (_req, _res, next) => next();

  router.post('/auth/register', authLimiter, validate(S.registerSchema), wrap(async (req, res) => {
    const { username, displayName, password } = req.body;
    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    let user;
    try {
      user = await repo.createUser({ username, displayName, passwordHash });
    } catch (err) {
      if (err.code === 'DUPLICATE') throw conflict('That username is already taken.', { field: 'username' });
      throw err;
    }
    res.status(201).json({ token: signToken(user, config), user: { id: user.id, username: user.username, displayName: user.displayName } });
  }));

  router.post('/auth/login', authLimiter, validate(S.loginSchema), wrap(async (req, res) => {
    const user = await repo.findUserByUsername(req.body.username);
    const ok = await bcrypt.compare(req.body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new ApiError(401, 'Incorrect username or password.', 'invalid_credentials');
    res.json({ token: signToken(user, config), user: { id: user.id, username: user.username, displayName: user.displayName } });
  }));

  router.get('/auth/me', auth, (req, res) => res.json({ user: req.user }));

  /* ------------------------------ trips ------------------------------ */
  router.get('/trips', auth, wrap(async (req, res) => {
    const trips = await repo.listTripsForUser(req.user.id);
    res.json({ trips: trips.map(t => ({ id: t.id, title: t.title, budgetPaisa: t.budgetPaisa, memberCount: t.members.length, myRole: findMember(t, req.user.id).role })) });
  }));

  router.post('/trips', auth, validate(S.tripCreateSchema), wrap(async (req, res) => {
    const leaderName = req.user.displayName.slice(0, 20);
    let trip;
    if (req.body.demo) {
      trip = await createDemoTrip(repo, { leader: req.user, leaderName });
      if (req.body.title !== trip.title) trip = await repo.updateTrip(trip.id, { title: req.body.title });
    } else {
      trip = await repo.createTrip({
        title: req.body.title, budgetPaisa: parseBudget(req.body.budget), createdBy: req.user.id,
        members: [{ name: leaderName, userId: req.user.id, role: 'leader' }]
      });
      await log(trip, req.user, `${leaderName} created the group “${trip.title}”.`);
    }
    res.status(201).json(publicTrip(trip, req.user.id));
  }));

  router.get('/trips/:tripId', auth, loadTrip, (req, res) => res.json(publicTrip(req.trip, req.user.id)));

  router.patch('/trips/:tripId', auth, loadTrip, need('trip:update'), validate(S.tripUpdateSchema), wrap(async (req, res) => {
    const patch = {};
    if (req.body.title !== undefined) patch.title = req.body.title;
    if (req.body.budget !== undefined) patch.budgetPaisa = parseBudget(req.body.budget);
    const trip = await repo.updateTrip(req.trip.id, patch);
    await log(trip, req.user, patch.title ? `Trip renamed to “${trip.title}”.` : `Budget set to ${rs(trip.budgetPaisa)}.`);
    res.json(publicTrip(trip, req.user.id));
  }));

  router.delete('/trips/:tripId', auth, loadTrip, need('trip:delete'), wrap(async (req, res) => {
    await repo.deleteTrip(req.trip.id);
    res.status(204).end();
  }));

  /* ------------------------------ members ------------------------------ */
  router.post('/trips/:tripId/members', auth, loadTrip, need('members:manage'), validate(S.memberCreateSchema), wrap(async (req, res) => {
    const name = req.body.name.replace(/\s+/g, ' ').trim();
    if (!NAME_PATTERN.test(name)) throw invalid("Member name must be 2-20 characters: letters, digits, spaces and . ' ( ) _ -", 'name');
    const { trip } = req;
    if (trip.members.length >= 25) throw conflict('A group can have at most 25 members.');
    if (trip.members.some(m => m.name.toLowerCase() === name.toLowerCase())) throw conflict(`A member named "${name}" is already in the group.`, { field: 'name' });
    let userId = null;
    if (req.body.username) {
      const account = await repo.findUserByUsername(req.body.username);
      if (!account) throw invalid(`No account with the username "${req.body.username}".`, 'username');
      if (trip.members.some(m => m.userId === account.id)) throw conflict('That account is already in this trip.', { field: 'username' });
      userId = account.id;
    }
    const members = [...trip.members, { name, userId, role: req.body.role || 'member' }];
    const updated = await repo.updateTrip(trip.id, { members });
    await log(trip, req.user, `${name} joined the group${userId ? ' (linked to an account)' : ''}.`);
    res.status(201).json(publicTrip(updated, req.user.id));
  }));

  router.patch('/trips/:tripId/members/:memberId', auth, loadTrip, need('members:manage'), validate(S.memberUpdateSchema), wrap(async (req, res) => {
    const { trip } = req;
    const target = trip.members.find(m => m.id === req.params.memberId);
    if (!target) throw notFound('Member not found.');
    if (target.role === 'leader' && req.body.role !== 'leader' && trip.members.filter(m => m.role === 'leader').length === 1) {
      throw conflict('A trip must keep at least one leader.');
    }
    const members = trip.members.map(m => (m.id === target.id ? { ...m, role: req.body.role } : m));
    const updated = await repo.updateTrip(trip.id, { members });
    await log(trip, req.user, `${target.name} is now a ${req.body.role}.`);
    res.json(publicTrip(updated, req.user.id));
  }));

  router.delete('/trips/:tripId/members/:memberId', auth, loadTrip, need('members:manage'), wrap(async (req, res) => {
    const { trip } = req;
    const target = trip.members.find(m => m.id === req.params.memberId);
    if (!target) throw notFound('Member not found.');
    if (trip.members.length <= 2) throw conflict('A group must have at least 2 members.');
    if (target.role === 'leader' && trip.members.filter(m => m.role === 'leader').length === 1) throw conflict('A trip must keep at least one leader.');
    const [expenses, settlements] = await Promise.all([repo.listExpenses(trip.id), repo.listSettlements(trip.id)]);
    const used = expenses.some(e => e.paidBy === target.id || e.shares.some(s => s.member === target.id))
      || settlements.some(s => s.from === target.id || s.to === target.id);
    if (used) throw conflict(`${target.name} is part of existing expenses or payments and cannot be removed.`);
    await repo.purgeDeletedExpensesForMember(trip.id, target.id);
    const updated = await repo.updateTrip(trip.id, { members: trip.members.filter(m => m.id !== target.id) });
    await log(trip, req.user, `${target.name} was removed from the group.`);
    res.json(publicTrip(updated, req.user.id));
  }));

  /* ------------------------------ expenses ------------------------------ */
  const expensePath = '/trips/:tripId/expenses';

  router.get(expensePath, auth, loadTrip, validate(S.expenseQuerySchema, 'query'), wrap(async (req, res) => {
    const list = await repo.listExpenses(req.trip.id, req.query);
    res.json({ count: list.length, expenses: list.map(e => publicExpense(e, req.trip, req.user)) });
  }));

  router.post(expensePath, auth, loadTrip, need('expense:create'), validate(S.expenseSchema), wrap(async (req, res) => {
    const data = buildExpense(req.body, req.trip);
    const expense = await repo.createExpense({ ...data, tripId: req.trip.id, createdBy: req.user.id });
    await log(req.trip, req.user, `${nameOf(req.trip, data.paidBy)} added “${data.description}” (${rs(data.amountPaisa)}) split among ${data.shares.length} members.`);
    res.status(201).json(publicExpense(expense, req.trip, req.user));
  }));

  /** Loads :expenseId inside the already-checked trip (so ids from other trips are simply "not found"). */
  const loadExpense = ({ allowDeleted = false } = {}) => wrap(async (req, _res, next) => {
    if (!ID.test(req.params.expenseId)) throw badRequest('Invalid expense id.', 'bad_id');
    const e = await repo.getExpense(req.trip.id, req.params.expenseId);
    if (!e || (e.deletedAt && !allowDeleted)) throw notFound('Expense not found.');
    req.expense = e;
    next();
  });
  const modify = need('expense:modify', req => ({ createdBy: req.expense.createdBy }));

  router.get(`${expensePath}/:expenseId`, auth, loadTrip, loadExpense(), (req, res) => res.json(publicExpense(req.expense, req.trip, req.user)));

  router.put(`${expensePath}/:expenseId`, auth, loadTrip, loadExpense(), modify, validate(S.expenseSchema), wrap(async (req, res) => {
    const old = req.expense;
    const data = buildExpense(req.body, req.trip);
    const updated = await repo.updateExpense(req.trip.id, old.id, { ...data, edited: true });
    await log(req.trip, req.user, `Corrected “${data.description}”: was ${rs(old.amountPaisa)} (paid by ${nameOf(req.trip, old.paidBy)}) ➔ now ${rs(data.amountPaisa)} (paid by ${nameOf(req.trip, data.paidBy)}).`);
    res.json(publicExpense(updated, req.trip, req.user));
  }));

  router.delete(`${expensePath}/:expenseId`, auth, loadTrip, loadExpense(), modify, wrap(async (req, res) => {
    await repo.updateExpense(req.trip.id, req.expense.id, { deletedAt: new Date() });
    await log(req.trip, req.user, `Deleted “${req.expense.description}” (${rs(req.expense.amountPaisa)}).`);
    res.json({ id: req.expense.id, deleted: true });
  }));

  router.post(`${expensePath}/:expenseId/restore`, auth, loadTrip, loadExpense({ allowDeleted: true }), modify, wrap(async (req, res) => {
    if (!req.expense.deletedAt) throw conflict('That expense is not deleted.');
    const restored = await repo.updateExpense(req.trip.id, req.expense.id, { deletedAt: null });
    await log(req.trip, req.user, `Restored “${req.expense.description}”.`);
    res.json(publicExpense(restored, req.trip, req.user));
  }));

  router.post(`${expensePath}/:expenseId/repeat`, auth, loadTrip, need('expense:create'), loadExpense(), wrap(async (req, res) => {
    const { id: _id, createdAt: _c, deletedAt: _d, ...copy } = req.expense;
    const created = await repo.createExpense({ ...copy, date: new Date().toISOString().slice(0, 10), edited: false, createdBy: req.user.id });
    await log(req.trip, req.user, `Repeated “${copy.description}” (${rs(copy.amountPaisa)}) dated today.`);
    res.status(201).json(publicExpense(created, req.trip, req.user));
  }));

  /* ------------------------------ summary (new view) ------------------------------ */
  router.get('/trips/:tripId/top-expenses', auth, loadTrip, wrap(async (req, res) => {
    const list = await repo.topExpenses(req.trip.id);
    res.json({ expenses: list.map(e => ({ description: e.description, amountPaisa: e.amountPaisa, date: e.date })) });
  }));

  router.get('/trips/:tripId/category-totals', auth, loadTrip, wrap(async (req, res) => {
    res.json({ totals: await repo.categoryTotals(req.trip.id) });
  }));

  router.get('/trips/:tripId/summary', auth, loadTrip, wrap(async (req, res) => {
    const [expenses, settlements] = await Promise.all([repo.listExpenses(req.trip.id), repo.listSettlements(req.trip.id)]);
    res.json(buildSummary(req.trip, expenses, settlements));
  }));

  router.get('/trips/:tripId/export.csv', auth, loadTrip, wrap(async (req, res) => {
    const expenses = await repo.listExpenses(req.trip.id);
    res.attachment('hisaab-statement.csv').type('text/csv').send(expensesCsv(req.trip, expenses));
  }));

  router.get('/trips/:tripId/settle-message', auth, loadTrip, wrap(async (req, res) => {
    const [expenses, settlements] = await Promise.all([repo.listExpenses(req.trip.id), repo.listSettlements(req.trip.id)]);
    res.json({ message: settleMessage(req.trip, buildSummary(req.trip, expenses, settlements)) });
  }));

  /* ------------------------------ settlements (new feature) ------------------------------ */
  const settlementPath = '/trips/:tripId/settlements';

  router.get(settlementPath, auth, loadTrip, wrap(async (req, res) => {
    const list = await repo.listSettlements(req.trip.id);
    res.json({ settlements: list.map(s => publicSettlement(s, req.trip, req.user)) });
  }));

  router.post(settlementPath, auth, loadTrip, validate(S.settlementSchema), wrap(async (req, res) => {
    const { from, to, amountPaisa } = req.body;
    const { trip } = req;
    if (!trip.members.some(m => m.id === from) || !trip.members.some(m => m.id === to)) throw invalid('Both people must be members of the group.', 'from');
    if (from === to) throw invalid('A member cannot pay themselves.', 'to');
    if (amountPaisa < 1 || amountPaisa > MAX_RUPEES * 100) throw invalid('Payment amount is out of range.', 'amountPaisa');
    if (!can(req.me, 'settlement:propose', { fromMember: from })) throw forbidden('You can only record payments that you made yourself.');
    const s = await repo.createSettlement({ tripId: trip.id, from, to, amountPaisa, status: 'pending', createdBy: req.user.id });
    await log(trip, req.user, `Payment proposed: ${nameOf(trip, from)} paid ${nameOf(trip, to)} ${rs(amountPaisa)}. Waiting for confirmation.`);
    res.status(201).json(publicSettlement(s, trip, req.user));
  }));

  const resolve = status => wrap(async (req, res) => {
    if (!ID.test(req.params.settlementId)) throw badRequest('Invalid payment id.', 'bad_id');
    const s = await repo.getSettlement(req.trip.id, req.params.settlementId);
    if (!s) throw notFound('Payment not found.');
    if (!can(req.me, 'settlement:resolve', { toMember: s.to })) throw forbidden('Only the person who receives the money (or the trip leader) can confirm or reject it.');
    if (s.status !== 'pending') throw conflict(`This payment was already ${s.status}.`);
    const updated = await repo.updateSettlement(req.trip.id, s.id, { status, resolvedBy: req.user.id, resolvedAt: new Date() });
    await log(req.trip, req.user, `Payment ${nameOf(req.trip, s.from)} ➔ ${nameOf(req.trip, s.to)} (${rs(s.amountPaisa)}) was ${status}.`);
    res.json(publicSettlement(updated, req.trip, req.user));
  });
  router.post(`${settlementPath}/:settlementId/confirm`, auth, loadTrip, resolve('confirmed'));
  router.post(`${settlementPath}/:settlementId/reject`, auth, loadTrip, resolve('rejected'));

  /* ------------------------------ activity ------------------------------ */
  router.get('/trips/:tripId/activity', auth, loadTrip, wrap(async (req, res) => {
    const list = await repo.listActivity(req.trip.id, 60);
    res.json({ activity: list.map(a => ({ id: a.id, message: a.message, createdAt: a.createdAt })) });
  }));
  router.delete('/trips/:tripId/activity', auth, loadTrip, need('activity:clear'), wrap(async (req, res) => {
    await repo.clearActivity(req.trip.id);
    res.status(204).end();
  }));

  return router;
}

/** Served at GET /api/docs and copied into docs/API.md */
export const ENDPOINTS = [
  ['POST', '/api/auth/register', 'public', 'Create account → 201 {token,user} · 409 username taken · 422 invalid'],
  ['POST', '/api/auth/login', 'public', 'Sign in → 200 {token,user} · 401 wrong credentials'],
  ['GET', '/api/auth/me', 'any user', 'Who am I → 200'],
  ['GET', '/api/trips', 'any user', 'My trips → 200'],
  ['POST', '/api/trips', 'any user', 'Create trip (optionally {demo:true}) → 201'],
  ['GET', '/api/trips/:tripId', 'trip member', 'Trip + members + my role → 200 · 404 not a member'],
  ['PATCH', '/api/trips/:tripId', 'leader', 'Rename / set budget → 200 · 403'],
  ['DELETE', '/api/trips/:tripId', 'leader', 'Delete trip → 204 · 403'],
  ['POST', '/api/trips/:tripId/members', 'leader', 'Add member (guest or linked account) → 201 · 409 duplicate'],
  ['PATCH', '/api/trips/:tripId/members/:memberId', 'leader', 'Change role → 200 · 409 last leader'],
  ['DELETE', '/api/trips/:tripId/members/:memberId', 'leader', 'Remove member → 200 · 409 in use'],
  ['GET', '/api/trips/:tripId/expenses', 'trip member', 'List with ?q=&category=&payer=&from=&to=&sort= → 200'],
  ['POST', '/api/trips/:tripId/expenses', 'leader, member', 'Create → 201 · 422 validation · 403 viewer'],
  ['GET', '/api/trips/:tripId/expenses/:id', 'trip member', 'One expense → 200 · 404'],
  ['PUT', '/api/trips/:tripId/expenses/:id', 'leader, or creator', 'Correct → 200 · 403 · 422'],
  ['DELETE', '/api/trips/:tripId/expenses/:id', 'leader, or creator', 'Soft delete → 200 · 403'],
  ['POST', '/api/trips/:tripId/expenses/:id/restore', 'leader, or creator', 'Undo delete → 200'],
  ['POST', '/api/trips/:tripId/expenses/:id/repeat', 'leader, member', 'Copy dated today → 201'],
  ['GET', '/api/trips/:tripId/top-expenses', 'trip member', 'Five biggest expenses'],
  ['GET', '/api/trips/:tripId/category-totals', 'trip member', 'Total spent in each category'],
  ['GET', '/api/trips/:tripId/summary', 'trip member', 'Totals, balances, simplified debts, categories → 200'],
  ['GET', '/api/trips/:tripId/settlements', 'trip member', 'Payments with status → 200'],
  ['POST', '/api/trips/:tripId/settlements', 'leader, or payer', 'Propose a payment → 201 · 403'],
  ['POST', '/api/trips/:tripId/settlements/:id/confirm', 'leader, or receiver', 'Confirm → 200 · 403 · 409 already resolved'],
  ['POST', '/api/trips/:tripId/settlements/:id/reject', 'leader, or receiver', 'Reject → 200 · 403 · 409'],
  ['GET', '/api/trips/:tripId/activity', 'trip member', 'Activity log → 200'],
  ['DELETE', '/api/trips/:tripId/activity', 'leader', 'Clear log → 204'],
  ['GET', '/api/health', 'public', 'Liveness check → 200']
].map(([method, path, access, description]) => ({ method, path, access, description }));
