import bcrypt from 'bcryptjs';
import express from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { ApiError, badRequest, conflict, forbidden, invalid, notFound, tooManyRequests } from '../errors.js';
import { buildExecutiveDashboard, buildSummary } from '../lib/balances.js';
import { generateSvgCaptcha, verifyCaptcha } from '../lib/captcha.js';
import { createDemoGroup } from '../lib/demo.js';
import { buildExpense } from '../lib/expenses.js';
import { MAX_RUPEES, rs, toPaisa } from '../lib/money.js';
import { can, findMember } from '../lib/permissions.js';
import { expensesCsv, settleMessage } from '../lib/report.js';
import { uploadFile } from '../lib/storage.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as S from '../schemas.js';

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .'()_-]{1,23}$/u;
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.3Yk3b6mG7Q8l8H8o7pQ5oH0k0Y4e';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

export function buildApiRouter({ repo, config }) {
  const router = express.Router();
  const auth = requireAuth(config, repo);

  /* ─── Helpers ─── */
  const nameOf = (group, memberId) => group.members.find(m => m.id === memberId)?.name ?? 'Unknown';
  const log = (group, user, message, action = 'info') =>
    repo.addActivity({ groupId: group.id, userId: user.id, action, message: message.slice(0, 240) });

  const publicUser = u => ({
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    displayName: u.displayName,
    dob: u.dob,
    avatarUrl: u.avatarUrl || null,
    defaultCurrency: u.defaultCurrency || 'PKR',
    theme: u.theme || 'light'
  });

  const publicGroup = (group, userId) => {
    const me = findMember(group, userId);
    return {
      id: group.id,
      title: group.title,
      description: group.description || '',
      category: group.category || 'Trips',
      currency: group.currency || 'PKR',
      budgetPaisa: group.budgetPaisa,
      inviteCode: group.inviteCode,
      archivedAt: group.archivedAt || null,
      myRole: me?.role ?? null,
      myMemberId: me?.id ?? null,
      members: group.members.map(m => ({
        id: m.id,
        name: m.name,
        email: m.email || null,
        role: m.role,
        hasAccount: !!m.userId,
        isMe: m.userId === userId
      }))
    };
  };

  const publicExpense = (e, group, user) => {
    const me = findMember(group, user.id);
    return {
      id: e.id,
      groupId: e.groupId,
      groupTitle: group.title,
      description: e.description,
      amountPaisa: e.amountPaisa,
      currency: e.currency,
      originalPaisa: e.originalPaisa,
      fxRate: e.fxRate,
      paidBy: e.paidBy,
      paidByName: nameOf(group, e.paidBy),
      date: e.date,
      category: e.category,
      splitMode: e.splitMode,
      shares: e.shares,
      note: e.note,
      receiptUrl: e.receiptUrl || null,
      edited: e.edited,
      deletedAt: e.deletedAt || null,
      createdByMe: e.createdBy === user.id,
      canModify: can(me, 'expense:modify', { createdBy: e.createdBy }, user.id)
    };
  };

  const publicSettlement = (s, group, user) => {
    const me = findMember(group, user.id);
    return {
      id: s.id,
      from: s.from,
      to: s.to,
      fromName: nameOf(group, s.from),
      toName: nameOf(group, s.to),
      amountPaisa: s.amountPaisa,
      status: s.status,
      note: s.note || '',
      createdAt: s.createdAt,
      resolvedAt: s.resolvedAt,
      canResolve: s.status === 'pending' && can(me, 'settlement:resolve', { toMember: s.to })
    };
  };

  const parseBudget = raw =>
    raw === undefined || raw === '' || raw === null || raw === 0 || raw === '0'
      ? 0
      : toPaisa(raw, 'Budget', { allowZero: true });

  /** Loads :groupId and verifies caller membership. Non-members receive 404 (prevents IDOR & group enumeration). */
  const loadGroup = wrap(async (req, _res, next) => {
    if (!UUID_RE.test(req.params.groupId)) throw badRequest('Invalid group id.', 'bad_id');
    const group = await repo.getGroup(req.params.groupId);
    const me = group && findMember(group, req.user.id);
    if (!group || !me) throw notFound('Group not found.');
    req.group = group;
    req.me = me;
    next();
  });

  const need = (action, resourceFn) => (req, _res, next) => {
    const resource = resourceFn ? resourceFn(req) : {};
    if (!can(req.me, action, resource, req.user.id)) {
      return next(forbidden(req.me.role === 'VIEWER'
        ? 'Viewers have read-only access to this group.'
        : 'Your role does not allow this action.'));
    }
    next();
  };

  /* ─── Health & Docs ─── */
  router.get('/health', (_req, res) => res.json({ status: 'ok', store: repo.kind, time: new Date().toISOString() }));
  router.get('/docs', (_req, res) => res.json({ name: 'HisaabKitab API', version: '3.0.0', endpoints: ENDPOINTS }));

  router.get('/rates', auth, wrap(async (_req, res) => res.json({ rates: await repo.getExchangeRates() })));

  /* ─── Auth & Security ─── */
  const authLimiter = config.rateLimit
    ? rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 30,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (_req, _res, next) => next(tooManyRequests('Too many authentication attempts. Please try again in 15 minutes.'))
      })
    : (_req, _res, next) => next();

  const captchaLimiter = config.rateLimit
    ? rateLimit({
        windowMs: 5 * 60 * 1000,
        limit: 60,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (_req, _res, next) => next(tooManyRequests('Too many CAPTCHA requests. Slow down and try again.'))
      })
    : (_req, _res, next) => next();

  router.get('/auth/captcha', captchaLimiter, (_req, res) => {
    res.json(generateSvgCaptcha(config));
  });

  router.post('/auth/register', authLimiter, validate(S.registerSchema), wrap(async (req, res) => {
    const { firstName, lastName, email, password, dob, captchaToken, captchaAnswer } = req.body;
    await verifyCaptcha({ captchaToken, captchaAnswer, remoteIp: req.ip, config, repo });

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const displayName = `${firstName} ${lastName}`.replace(/\s+/g, ' ').trim();
    let user;
    try {
      user = await repo.createUser({
        email,
        firstName,
        lastName,
        displayName,
        dob,
        passwordHash
      });
    } catch (err) {
      if (err.code === 'DUPLICATE') {
        throw conflict('An account with this email already exists.', { field: 'email' });
      }
      throw err;
    }

    res.status(201).json({
      token: signToken(user, config, { rememberMe: true }),
      user: publicUser(user)
    });
  }));

  router.post('/auth/login', authLimiter, validate(S.loginSchema), wrap(async (req, res) => {
    const { email, password, rememberMe, captchaToken, captchaAnswer } = req.body;
    await verifyCaptcha({ captchaToken, captchaAnswer, remoteIp: req.ip, config, repo });

    const user = await repo.findUserByEmail(email);
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw tooManyRequests('Account temporarily locked due to repeated failed attempts. Please try again in 15 minutes.');
    }

    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      if (user) await repo.recordFailedLogin(user.id, 5, 15);
      throw new ApiError(401, 'Invalid email or password.', 'invalid_credentials');
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await repo.resetLoginAttempts(user.id);
    }

    res.json({
      token: signToken(user, config, { rememberMe }),
      user: publicUser(user)
    });
  }));

  router.get('/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

  router.patch('/auth/profile', auth, validate(S.profileUpdateSchema), wrap(async (req, res) => {
    const patch = { ...req.body };
    if (patch.firstName || patch.lastName) {
      const fn = patch.firstName ?? req.user.firstName;
      const ln = patch.lastName ?? req.user.lastName;
      patch.displayName = `${fn} ${ln}`.replace(/\s+/g, ' ').trim();
    }
    const updated = await repo.updateUser(req.user.id, patch);
    res.json({ user: publicUser(updated) });
  }));

  router.post('/auth/change-password', auth, validate(S.passwordChangeSchema), wrap(async (req, res) => {
    const user = await repo.findUserById(req.user.id);
    const ok = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!ok) throw invalid('Current password is incorrect.', 'currentPassword');
    const passwordHash = await bcrypt.hash(req.body.newPassword, config.bcryptRounds);
    await repo.updateUser(user.id, { passwordHash });
    res.json({ updated: true });
  }));

  /* ─── Uploads (Supabase Storage) ─── */
  router.post('/uploads/receipt', auth, upload.single('file'), wrap(async (req, res) => {
    const uploaded = await uploadFile({ file: req.file, bucket: 'receipts', ownerId: req.user.id, config });
    res.status(201).json(uploaded);
  }));

  router.post('/uploads/avatar', auth, upload.single('file'), wrap(async (req, res) => {
    const uploaded = await uploadFile({ file: req.file, bucket: 'avatars', ownerId: req.user.id, config });
    const updated = await repo.updateUser(req.user.id, { avatarUrl: uploaded.url });
    res.status(201).json({ ...uploaded, user: publicUser(updated) });
  }));

  /* ─── Executive Dashboard & Cross-Group Ledger ─── */
  router.get('/dashboard', auth, wrap(async (req, res) => {
    const groups = await repo.listGroupsForUser(req.user.id);
    const groupIds = groups.map(g => g.id);
    const [allExpenses, allSettlements, allActivity] = await Promise.all([
      repo.listExpensesForGroups(groupIds),
      repo.listSettlementsForGroups(groupIds),
      repo.listActivityForGroups(groupIds, 30)
    ]);

    const expensesByGroup = new Map();
    for (const e of allExpenses) {
      if (!expensesByGroup.has(e.groupId)) expensesByGroup.set(e.groupId, []);
      expensesByGroup.get(e.groupId).push(e);
    }
    const settlementsByGroup = new Map();
    for (const s of allSettlements) {
      if (!settlementsByGroup.has(s.groupId)) settlementsByGroup.set(s.groupId, []);
      settlementsByGroup.get(s.groupId).push(s);
    }

    const groupNames = new Map(groups.map(g => [g.id, g.title]));
    const enrichedActivity = allActivity.map(a => ({
      ...a,
      groupTitle: groupNames.get(a.groupId) || 'Group'
    }));

    res.json(buildExecutiveDashboard(req.user.id, groups, expensesByGroup, settlementsByGroup, enrichedActivity));
  }));

  router.get('/expenses', auth, validate(S.expenseQuerySchema, 'query'), wrap(async (req, res) => {
    const groups = await repo.listGroupsForUser(req.user.id);
    const groupFilter = req.query.groupId;
    const targetGroups = groupFilter && UUID_RE.test(String(groupFilter))
      ? groups.filter(g => g.id === groupFilter)
      : groups;

    const groupMap = new Map(targetGroups.map(g => [g.id, g]));
    let all = [];
    for (const g of targetGroups) {
      const items = await repo.listExpenses(g.id, { ...req.query, paginate: false });
      all.push(...items.map(e => publicExpense(e, g, req.user)));
    }

    const sortFns = {
      date_desc: (a, b) => b.date.localeCompare(a.date),
      date_asc: (a, b) => a.date.localeCompare(b.date),
      amount_desc: (a, b) => b.amountPaisa - a.amountPaisa,
      amount_asc: (a, b) => a.amountPaisa - b.amountPaisa
    };
    all.sort(sortFns[req.query.sort || 'date_desc']);

    const total = all.length;
    const page = req.query.page || 1;
    const limit = req.query.limit || 20;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    res.json({
      expenses: all.slice(offset, offset + limit),
      total,
      page,
      limit,
      totalPages,
      groups: [...groupMap.values()].map(g => ({ id: g.id, title: g.title }))
    });
  }));

  /* ─── Groups ─── */
  router.get('/groups', auth, wrap(async (req, res) => {
    const groups = await repo.listGroupsForUser(req.user.id);
    const groupIds = groups.map(g => g.id);
    const [allExpenses, allSettlements] = await Promise.all([
      repo.listExpensesForGroups(groupIds),
      repo.listSettlementsForGroups(groupIds)
    ]);

    res.json({
      groups: groups.map(g => {
        const gExp = allExpenses.filter(e => e.groupId === g.id);
        const gSet = allSettlements.filter(s => s.groupId === g.id);
        const summary = buildSummary(g, gExp, gSet);
        const me = findMember(g, req.user.id);
        const myNet = me ? (summary.members.find(m => m.id === me.id)?.net ?? 0) : 0;
        return {
          id: g.id,
          title: g.title,
          description: g.description,
          category: g.category,
          currency: g.currency,
          budgetPaisa: g.budgetPaisa,
          inviteCode: g.inviteCode,
          archivedAt: g.archivedAt,
          memberCount: g.members.length,
          expenseCount: summary.expenseCount,
          totalPaisa: summary.totalPaisa,
          myNetPaisa: myNet,
          pendingSettlements: summary.pendingSettlements,
          myRole: me.role
        };
      })
    });
  }));

  router.post('/groups', auth, validate(S.groupCreateSchema), wrap(async (req, res) => {
    const leaderName = (req.user.firstName || req.user.displayName).slice(0, 24);
    let group;
    if (req.body.demo) {
      group = await createDemoGroup(repo, { leader: req.user, leaderName });
      if (req.body.title && req.body.title !== group.title) {
        group = await repo.updateGroup(group.id, { title: req.body.title });
      }
    } else {
      group = await repo.createGroup({
        title: req.body.title,
        description: req.body.description || '',
        category: req.body.category || 'Trips',
        currency: req.body.currency || req.user.defaultCurrency || 'PKR',
        budgetPaisa: parseBudget(req.body.budget),
        createdBy: req.user.id,
        members: [{ name: leaderName, userId: req.user.id, email: req.user.email, role: 'OWNER' }]
      });
      await log(group, req.user, `${leaderName} created the group "${group.title}".`, 'group:created');
    }
    res.status(201).json(publicGroup(group, req.user.id));
  }));

  router.get('/groups/invite/:inviteCode', auth, wrap(async (req, res) => {
    const group = await repo.getGroupByInviteCode(req.params.inviteCode);
    if (!group) throw notFound('Invite link is invalid or expired.');
    const alreadyMember = !!findMember(group, req.user.id);
    res.json({
      id: group.id,
      title: group.title,
      description: group.description,
      category: group.category,
      memberCount: group.members.length,
      alreadyMember
    });
  }));

  router.post('/groups/join/:inviteCode', auth, wrap(async (req, res) => {
    const group = await repo.getGroupByInviteCode(req.params.inviteCode);
    if (!group) throw notFound('Invite link is invalid or expired.');
    if (group.archivedAt) throw conflict('Cannot join an archived group.');
    const existing = findMember(group, req.user.id);
    if (existing) return res.json(publicGroup(group, req.user.id));
    if (group.members.length >= 30) throw conflict('This group has reached the maximum of 30 members.');

    let baseName = (req.user.firstName || req.user.displayName).slice(0, 20);
    let candidate = baseName;
    let idx = 2;
    while (group.members.some(m => m.name.toLowerCase() === candidate.toLowerCase())) {
      candidate = `${baseName.slice(0, 16)} ${idx++}`;
    }

    await repo.addGroupMember(group.id, {
      name: candidate,
      email: req.user.email,
      userId: req.user.id,
      role: 'MEMBER'
    });
    const updated = await repo.getGroup(group.id);
    await log(updated, req.user, `${candidate} joined via invite link.`, 'member:joined');
    res.status(201).json(publicGroup(updated, req.user.id));
  }));

  router.get('/groups/:groupId', auth, loadGroup, (req, res) => res.json(publicGroup(req.group, req.user.id)));

  router.patch('/groups/:groupId', auth, loadGroup, need('group:update'), validate(S.groupUpdateSchema), wrap(async (req, res) => {
    const patch = {};
    if (req.body.title !== undefined) patch.title = req.body.title;
    if (req.body.description !== undefined) patch.description = req.body.description;
    if (req.body.category !== undefined) patch.category = req.body.category;
    if (req.body.budget !== undefined) patch.budgetPaisa = parseBudget(req.body.budget);
    if (req.body.archived !== undefined) patch.archivedAt = req.body.archived ? new Date() : null;

    const group = await repo.updateGroup(req.group.id, patch);
    await log(group, req.user, `Group settings updated by ${req.me.name}.`, 'group:updated');
    res.json(publicGroup(group, req.user.id));
  }));

  router.delete('/groups/:groupId', auth, loadGroup, need('group:delete'), wrap(async (req, res) => {
    await repo.deleteGroup(req.group.id);
    res.status(204).end();
  }));

  /* ─── Members ─── */
  router.post('/groups/:groupId/members', auth, loadGroup, validate(S.memberCreateSchema), wrap(async (req, res) => {
    const requestedRole = req.body.role || 'MEMBER';
    if (!can(req.me, 'members:manage', { newRole: requestedRole }, req.user.id)) {
      throw forbidden('Your role does not allow adding a member with that role.');
    }

    const name = req.body.name.replace(/\s+/g, ' ').trim();
    if (!NAME_PATTERN.test(name)) {
      throw invalid("Member name must be 2-24 characters: letters, digits, spaces and . ' ( ) _ -", 'name');
    }

    const { group } = req;
    if (group.members.length >= 30) throw conflict('A group can have at most 30 members.');
    if (group.members.some(m => m.name.toLowerCase() === name.toLowerCase())) {
      throw conflict(`A member named "${name}" is already in the group.`, { field: 'name' });
    }

    let userId = null;
    const email = req.body.email ? req.body.email.trim().toLowerCase() : null;
    if (email) {
      const account = await repo.findUserByEmail(email);
      if (account) {
        if (group.members.some(m => m.userId === account.id)) {
          throw conflict('That user is already a member of this group.', { field: 'email' });
        }
        userId = account.id;
      }
    }

    await repo.addGroupMember(group.id, { name, email, userId, role: requestedRole });
    const updated = await repo.getGroup(group.id);
    await log(updated, req.user, `${name} joined as ${requestedRole}${userId ? ' (linked account)' : ''}.`, 'member:added');
    res.status(201).json(publicGroup(updated, req.user.id));
  }));

  router.patch('/groups/:groupId/members/:memberId', auth, loadGroup, validate(S.memberUpdateSchema), wrap(async (req, res) => {
    const { group } = req;
    const target = group.members.find(m => m.id === req.params.memberId);
    if (!target) throw notFound('Member not found.');

    if (!can(req.me, 'members:manage', { targetRole: target.role, newRole: req.body.role }, req.user.id)) {
      throw forbidden('Your role cannot change this member role.');
    }

    if (target.role === 'OWNER' && req.body.role !== 'OWNER' && group.members.filter(m => m.role === 'OWNER').length === 1) {
      throw conflict('A group must keep at least one OWNER.');
    }

    const updated = await repo.updateGroupMember(group.id, target.id, { role: req.body.role });
    await log(updated, req.user, `${target.name} role changed to ${req.body.role}.`, 'member:role');
    res.json(publicGroup(updated, req.user.id));
  }));

  router.delete('/groups/:groupId/members/:memberId', auth, loadGroup, wrap(async (req, res) => {
    const { group } = req;
    const target = group.members.find(m => m.id === req.params.memberId);
    if (!target) throw notFound('Member not found.');

    if (!can(req.me, 'members:manage', { targetRole: target.role }, req.user.id)) {
      throw forbidden('Your role cannot remove this member.');
    }
    if (group.members.length <= 1) throw conflict('A group must have at least 1 member.');
    if (target.role === 'OWNER' && group.members.filter(m => m.role === 'OWNER').length === 1) {
      throw conflict('Cannot remove the sole OWNER of the group.');
    }

    const [expenses, settlements] = await Promise.all([repo.listExpenses(group.id), repo.listSettlements(group.id)]);
    const used = expenses.some(e => e.paidBy === target.id || e.shares.some(s => s.member === target.id))
      || settlements.some(s => s.from === target.id || s.to === target.id);
    if (used) {
      throw conflict(`${target.name} is part of existing expenses or settlements and cannot be removed.`);
    }

    await repo.purgeDeletedExpensesForMember(group.id, target.id);
    const updated = await repo.removeGroupMember(group.id, target.id);
    await log(updated, req.user, `${target.name} was removed from the group.`, 'member:removed');
    res.json(publicGroup(updated, req.user.id));
  }));

  /* ─── Expenses (with Server-Side Pagination & Multi-Filter) ─── */
  const expensePath = '/groups/:groupId/expenses';

  router.get(expensePath, auth, loadGroup, validate(S.expenseQuerySchema, 'query'), wrap(async (req, res) => {
    const result = await repo.listExpenses(req.group.id, { ...req.query, paginate: true });
    res.json({
      count: result.total,
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      expenses: result.items.map(e => publicExpense(e, req.group, req.user))
    });
  }));

  router.post(expensePath, auth, loadGroup, need('expense:create'), validate(S.expenseSchema), wrap(async (req, res) => {
    if (req.group.archivedAt) throw conflict('This group is archived and read-only.');
    const data = buildExpense(req.body, req.group, await repo.getExchangeRates());
    const expense = await repo.createExpense({ ...data, groupId: req.group.id, createdBy: req.user.id });
    await log(
      req.group,
      req.user,
      `${nameOf(req.group, data.paidBy)} added "${data.description}" (${rs(data.amountPaisa)}) split among ${data.shares.length} members.`,
      'expense:created'
    );
    res.status(201).json(publicExpense(expense, req.group, req.user));
  }));

  const loadExpense = ({ allowDeleted = false } = {}) => wrap(async (req, _res, next) => {
    if (!UUID_RE.test(req.params.expenseId)) throw badRequest('Invalid expense id.', 'bad_id');
    const e = await repo.getExpense(req.group.id, req.params.expenseId);
    if (!e || (e.deletedAt && !allowDeleted)) throw notFound('Expense not found.');
    req.expense = e;
    next();
  });

  const modify = need('expense:modify', req => ({ createdBy: req.expense.createdBy }));

  router.get(`${expensePath}/:expenseId`, auth, loadGroup, loadExpense(), (req, res) =>
    res.json(publicExpense(req.expense, req.group, req.user))
  );

  router.get(`${expensePath}/:expenseId/history`, auth, loadGroup, loadExpense({ allowDeleted: true }), wrap(async (req, res) => {
    const list = await repo.listExpenseHistory(req.expense.id);
    res.json({ history: list.map(h => ({ ...h, changedByName: findMember(req.group, h.changedBy)?.name ?? 'Unknown' })) });
  }));

  router.put(`${expensePath}/:expenseId`, auth, loadGroup, loadExpense(), modify, validate(S.expenseSchema), wrap(async (req, res) => {
    if (req.group.archivedAt) throw conflict('This group is archived and read-only.');
    const old = req.expense;
    const data = buildExpense(req.body, req.group, await repo.getExchangeRates(), old);
    const updated = await repo.updateExpense(req.group.id, old.id, { ...data, edited: true, updatedBy: req.user.id });
    await log(
      req.group,
      req.user,
      `Updated "${data.description}": ${rs(old.amountPaisa)} -> ${rs(data.amountPaisa)}.`,
      'expense:updated'
    );
    res.json(publicExpense(updated, req.group, req.user));
  }));

  router.delete(`${expensePath}/:expenseId`, auth, loadGroup, loadExpense(), modify, wrap(async (req, res) => {
    await repo.updateExpense(req.group.id, req.expense.id, { deletedAt: new Date(), updatedBy: req.user.id });
    await log(req.group, req.user, `Deleted "${req.expense.description}" (${rs(req.expense.amountPaisa)}).`, 'expense:deleted');
    res.json({ id: req.expense.id, deleted: true });
  }));

  router.post(`${expensePath}/:expenseId/restore`, auth, loadGroup, loadExpense({ allowDeleted: true }), modify, wrap(async (req, res) => {
    if (!req.expense.deletedAt) throw conflict('That expense is not deleted.');
    const restored = await repo.updateExpense(req.group.id, req.expense.id, { deletedAt: null, updatedBy: req.user.id });
    await log(req.group, req.user, `Restored "${req.expense.description}".`, 'expense:restored');
    res.json(publicExpense(restored, req.group, req.user));
  }));

  router.post(`${expensePath}/:expenseId/repeat`, auth, loadGroup, need('expense:create'), loadExpense(), wrap(async (req, res) => {
    const { id: _id, createdAt: _c, updatedAt: _u, deletedAt: _d, ...copy } = req.expense;
    const created = await repo.createExpense({
      ...copy,
      date: new Date().toISOString().slice(0, 10),
      edited: false,
      createdBy: req.user.id
    });
    await log(req.group, req.user, `Repeated "${copy.description}" (${rs(copy.amountPaisa)}) for today.`, 'expense:created');
    res.status(201).json(publicExpense(created, req.group, req.user));
  }));

  /* ─── Summary & Export ─── */
  router.get('/groups/:groupId/summary', auth, loadGroup, wrap(async (req, res) => {
    const [expenses, settlements] = await Promise.all([
      repo.listExpenses(req.group.id),
      repo.listSettlements(req.group.id)
    ]);
    res.json(buildSummary(req.group, expenses, settlements));
  }));

  router.get('/groups/:groupId/export.csv', auth, loadGroup, wrap(async (req, res) => {
    const expenses = await repo.listExpenses(req.group.id);
    const slug = req.group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'group';
    res.attachment(`hisaabkitab-${slug}.csv`).type('text/csv').send(expensesCsv(req.group, expenses));
  }));

  router.get('/groups/:groupId/settle-message', auth, loadGroup, wrap(async (req, res) => {
    const [expenses, settlements] = await Promise.all([
      repo.listExpenses(req.group.id),
      repo.listSettlements(req.group.id)
    ]);
    res.json({ message: settleMessage(req.group, buildSummary(req.group, expenses, settlements)) });
  }));

  /* ─── Settlements ─── */
  const settlementPath = '/groups/:groupId/settlements';

  router.get(settlementPath, auth, loadGroup, wrap(async (req, res) => {
    const list = await repo.listSettlements(req.group.id);
    res.json({ settlements: list.map(s => publicSettlement(s, req.group, req.user)) });
  }));

  router.post(settlementPath, auth, loadGroup, validate(S.settlementSchema), wrap(async (req, res) => {
    const { from, to, amountPaisa, note } = req.body;
    const { group } = req;
    if (!group.members.some(m => m.id === from) || !group.members.some(m => m.id === to)) {
      throw invalid('Both people must be members of the group.', 'from');
    }
    if (from === to) throw invalid('A member cannot pay themselves.', 'to');
    if (amountPaisa < 1 || amountPaisa > MAX_RUPEES * 100) {
      throw invalid('Settlement amount is out of range.', 'amountPaisa');
    }
    if (!can(req.me, 'settlement:propose', { fromMember: from })) {
      throw forbidden('You can only record payments that you made yourself.');
    }

    const s = await repo.createSettlement({
      groupId: group.id,
      from,
      to,
      amountPaisa,
      note: note || '',
      status: 'pending',
      createdBy: req.user.id
    });
    await log(group, req.user, `Payment proposed: ${nameOf(group, from)} paid ${nameOf(group, to)} ${rs(amountPaisa)}.`, 'settlement:proposed');
    res.status(201).json(publicSettlement(s, group, req.user));
  }));

  const resolve = status => wrap(async (req, res) => {
    if (!UUID_RE.test(req.params.settlementId)) throw badRequest('Invalid settlement id.', 'bad_id');
    const s = await repo.getSettlement(req.group.id, req.params.settlementId);
    if (!s) throw notFound('Settlement not found.');
    if (!can(req.me, 'settlement:resolve', { toMember: s.to })) {
      throw forbidden('Only the receiver (or an OWNER/ADMIN) can confirm or reject this payment.');
    }
    if (s.status !== 'pending') throw conflict(`This payment was already ${s.status}.`);

    const updated = await repo.updateSettlement(req.group.id, s.id, {
      status,
      resolvedBy: req.user.id,
      resolvedAt: new Date()
    });
    await log(req.group, req.user, `Payment ${nameOf(req.group, s.from)} -> ${nameOf(req.group, s.to)} (${rs(s.amountPaisa)}) ${status}.`, `settlement:${status}`);
    res.json(publicSettlement(updated, req.group, req.user));
  });

  router.post(`${settlementPath}/:settlementId/confirm`, auth, loadGroup, resolve('confirmed'));
  router.post(`${settlementPath}/:settlementId/reject`, auth, loadGroup, resolve('rejected'));

  /* ─── Activity ─── */
  router.get('/groups/:groupId/activity', auth, loadGroup, wrap(async (req, res) => {
    const list = await repo.listActivity(req.group.id, 60);
    res.json({ activity: list.map(a => ({ id: a.id, action: a.action, message: a.message, createdAt: a.createdAt })) });
  }));

  router.delete('/groups/:groupId/activity', auth, loadGroup, need('activity:clear'), wrap(async (req, res) => {
    await repo.clearActivity(req.group.id);
    res.status(204).end();
  }));

  return router;
}

export const ENDPOINTS = [
  ['GET', '/api/health', 'public', 'Liveness & database check'],
  ['GET', '/api/auth/captcha', 'public', 'Generate CAPTCHA challenge'],
  ['POST', '/api/auth/register', 'public', 'Sign up with First/Last Name, Email, Strong Password, DOB (13+), Terms, CAPTCHA'],
  ['POST', '/api/auth/login', 'public', 'Sign in with Email, Password, CAPTCHA, Remember Me'],
  ['GET', '/api/auth/me', 'authenticated', 'Current user profile'],
  ['PATCH', '/api/auth/profile', 'authenticated', 'Update profile, DOB, currency, theme'],
  ['POST', '/api/auth/change-password', 'authenticated', 'Change password'],
  ['POST', '/api/uploads/receipt', 'authenticated', 'Upload expense receipt to Supabase Storage'],
  ['POST', '/api/uploads/avatar', 'authenticated', 'Upload user avatar to Supabase Storage'],
  ['GET', '/api/rates', 'authenticated', 'Current exchange rates to PKR'],
  ['GET', '/api/dashboard', 'authenticated', 'Executive KPIs, charts & cross-group activity'],
  ['GET', '/api/expenses', 'authenticated', 'Global paginated expense search & filters'],
  ['GET', '/api/groups', 'authenticated', 'List user groups'],
  ['POST', '/api/groups', 'authenticated', 'Create group or load demo group'],
  ['GET', '/api/groups/invite/:code', 'authenticated', 'Preview group invite link'],
  ['POST', '/api/groups/join/:code', 'authenticated', 'Join group via invite link'],
  ['GET', '/api/groups/:groupId', 'group member', 'Group details & members'],
  ['PATCH', '/api/groups/:groupId', 'OWNER, ADMIN', 'Update group settings / archive'],
  ['DELETE', '/api/groups/:groupId', 'OWNER', 'Delete group'],
  ['POST', '/api/groups/:groupId/members', 'OWNER, ADMIN', 'Add/invite member'],
  ['PATCH', '/api/groups/:groupId/members/:memberId', 'OWNER, ADMIN', 'Change member role'],
  ['DELETE', '/api/groups/:groupId/members/:memberId', 'OWNER, ADMIN', 'Remove unused member'],
  ['GET', '/api/groups/:groupId/expenses', 'group member', 'Paginated group expenses with filters'],
  ['POST', '/api/groups/:groupId/expenses', 'OWNER, ADMIN, MEMBER', 'Create expense'],
  ['GET', '/api/groups/:groupId/expenses/:expenseId/history', 'group member', 'Previous versions of an expense'],
  ['PUT', '/api/groups/:groupId/expenses/:expenseId', 'OWNER, ADMIN, creator', 'Update expense'],
  ['DELETE', '/api/groups/:groupId/expenses/:expenseId', 'OWNER, ADMIN, creator', 'Soft delete expense'],
  ['POST', '/api/groups/:groupId/expenses/:expenseId/restore', 'OWNER, ADMIN, creator', 'Restore expense'],
  ['POST', '/api/groups/:groupId/expenses/:expenseId/repeat', 'OWNER, ADMIN, MEMBER', 'Repeat expense today'],
  ['GET', '/api/groups/:groupId/summary', 'group member', 'Summary, balances & simplified debts'],
  ['GET', '/api/groups/:groupId/export.csv', 'group member', 'CSV ledger export'],
  ['GET', '/api/groups/:groupId/settlements', 'group member', 'List settlements'],
  ['POST', '/api/groups/:groupId/settlements', 'OWNER, ADMIN, payer', 'Propose settlement'],
  ['POST', '/api/groups/:groupId/settlements/:settlementId/confirm', 'OWNER, ADMIN, receiver', 'Confirm settlement'],
  ['POST', '/api/groups/:groupId/settlements/:settlementId/reject', 'OWNER, ADMIN, receiver', 'Reject settlement']
].map(([method, path, access, description]) => ({ method, path, access, description }));
