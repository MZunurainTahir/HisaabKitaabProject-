import crypto from 'node:crypto';
import pg from 'pg';

// Keep PostgreSQL DATE (1082) as 'YYYY-MM-DD' string and BIGINT (20) as safe JS integer
pg.types.setTypeParser(1082, val => val);
pg.types.setTypeParser(20, val => Number(val));

const toUser = r => r && {
  id: r.id,
  email: r.email,
  username: r.username,
  firstName: r.first_name,
  lastName: r.last_name,
  displayName: r.display_name,
  dob: r.dob,
  avatarUrl: r.avatar_url || null,
  defaultCurrency: r.default_currency || 'PKR',
  theme: r.theme || 'light',
  passwordHash: r.password_hash,
  failedLoginAttempts: r.failed_login_attempts ?? 0,
  lockedUntil: r.locked_until ? new Date(r.locked_until) : null,
  termsAcceptedAt: r.terms_accepted_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at
};

const toMember = m => ({
  id: m.id,
  name: m.name,
  email: m.email || null,
  userId: m.user_id || null,
  role: m.role
});

const toGroup = (g, members = []) => g && {
  id: g.id,
  title: g.title,
  description: g.description || '',
  category: g.category || 'Trips',
  currency: g.currency || 'PKR',
  budgetPaisa: Number(g.budget_paisa ?? 0),
  inviteCode: g.invite_code,
  archivedAt: g.archived_at || null,
  createdBy: g.created_by,
  createdAt: g.created_at,
  updatedAt: g.updated_at,
  members: members.map(toMember)
};

const toExpense = e => e && {
  id: e.id,
  groupId: e.group_id,
  description: e.description,
  amountPaisa: Number(e.amount_paisa),
  currency: e.currency,
  originalPaisa: Number(e.original_paisa),
  paidBy: e.paid_by,
  date: e.expense_date,
  category: e.category,
  splitMode: e.split_mode,
  shares: Array.isArray(e.shares) ? e.shares : JSON.parse(e.shares),
  note: e.note || '',
  receiptUrl: e.receipt_url || null,
  edited: !!e.edited,
  fxRate: e.fx_rate == null ? null : Number(e.fx_rate),
  createdBy: e.created_by,
  deletedAt: e.deleted_at || null,
  createdAt: e.created_at,
  updatedAt: e.updated_at
};

const toSettlement = s => s && {
  id: s.id,
  groupId: s.group_id,
  from: s.from_member,
  to: s.to_member,
  amountPaisa: Number(s.amount_paisa),
  status: s.status,
  note: s.note || '',
  createdBy: s.created_by,
  resolvedBy: s.resolved_by || null,
  resolvedAt: s.resolved_at || null,
  createdAt: s.created_at
};

const toActivity = a => a && {
  id: a.id,
  groupId: a.group_id,
  userId: a.user_id || null,
  action: a.action || 'info',
  message: a.message,
  createdAt: a.created_at
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const newInviteCode = () => crypto.randomBytes(6).toString('base64url');

export async function connectPostgres(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: { rejectUnauthorized: false }
  });
  await pool.query('SELECT 1');
  return pool;
}

export function createPostgresRepo(pool) {
  async function loadMembersForGroups(groupIds) {
    if (!groupIds.length) return new Map();
    const { rows } = await pool.query(
      'SELECT * FROM public.group_members WHERE group_id = ANY($1::uuid[]) ORDER BY created_at ASC, id ASC',
      [groupIds]
    );
    const map = new Map();
    for (const r of rows) {
      if (!map.has(r.group_id)) map.set(r.group_id, []);
      map.get(r.group_id).push(r);
    }
    return map;
  }

  return {
    kind: 'postgres',

    /* ─── Users ─── */
    async createUser({ email, username = null, firstName, lastName, displayName, dob, passwordHash, defaultCurrency = 'PKR', theme = 'light' }) {
      try {
        const { rows } = await pool.query(
          `INSERT INTO public.users (email, username, first_name, last_name, display_name, dob, password_hash, default_currency, theme, terms_accepted_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
           RETURNING *`,
          [email.toLowerCase(), username ? username.toLowerCase() : null, firstName, lastName, displayName, dob, passwordHash, defaultCurrency, theme]
        );
        return toUser(rows[0]);
      } catch (err) {
        if (err.code === '23505') {
          const e = new Error('An account with this email already exists.');
          e.code = 'DUPLICATE';
          throw e;
        }
        throw err;
      }
    },

    async findUserByEmail(email) {
      const { rows } = await pool.query('SELECT * FROM public.users WHERE email = $1', [String(email).trim().toLowerCase()]);
      return toUser(rows[0]);
    },

    async findUserById(id) {
      if (!UUID_RE.test(String(id))) return null;
      const { rows } = await pool.query('SELECT * FROM public.users WHERE id = $1', [id]);
      return toUser(rows[0]);
    },

    async updateUser(id, patch) {
      if (!UUID_RE.test(String(id))) return null;
      const sets = [];
      const vals = [];
      const map = {
        firstName: 'first_name',
        lastName: 'last_name',
        displayName: 'display_name',
        dob: 'dob',
        avatarUrl: 'avatar_url',
        defaultCurrency: 'default_currency',
        theme: 'theme',
        passwordHash: 'password_hash'
      };
      for (const [k, col] of Object.entries(map)) {
        if (k in patch) {
          vals.push(patch[k]);
          sets.push(`${col} = $${vals.length}`);
        }
      }
      if (!sets.length) return this.findUserById(id);
      vals.push(id);
      const { rows } = await pool.query(
        `UPDATE public.users SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
        vals
      );
      return toUser(rows[0]);
    },

    async recordFailedLogin(userId, maxAttempts = 5, lockMinutes = 15) {
      const { rows } = await pool.query(
        `UPDATE public.users
         SET failed_login_attempts = failed_login_attempts + 1,
             locked_until = CASE
               WHEN failed_login_attempts + 1 >= $2 THEN NOW() + ($3 || ' minutes')::interval
               ELSE locked_until
             END
         WHERE id = $1
         RETURNING *`,
        [userId, maxAttempts, String(lockMinutes)]
      );
      return toUser(rows[0]);
    },

    async resetLoginAttempts(userId) {
      await pool.query(
        'UPDATE public.users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1',
        [userId]
      );
    },

    /* ─── Groups & Members ─── */
    async createGroup({ title, description = '', category = 'Trips', currency = 'PKR', budgetPaisa = 0, createdBy, members }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const inviteCode = newInviteCode();
        const { rows: gRows } = await client.query(
          `INSERT INTO public.groups (title, description, category, currency, budget_paisa, invite_code, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING *`,
          [title, description, category, currency, budgetPaisa, inviteCode, createdBy]
        );
        const group = gRows[0];
        const insertedMembers = [];
        for (const m of members) {
          const { rows: mRows } = await client.query(
            `INSERT INTO public.group_members (group_id, user_id, name, email, role)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [group.id, m.userId ?? null, m.name, m.email ?? null, m.role]
          );
          insertedMembers.push(mRows[0]);
        }
        await client.query('COMMIT');
        return toGroup(group, insertedMembers);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async getGroup(id) {
      if (!UUID_RE.test(String(id))) return null;
      const { rows } = await pool.query('SELECT * FROM public.groups WHERE id = $1', [id]);
      if (!rows[0]) return null;
      const { rows: members } = await pool.query(
        'SELECT * FROM public.group_members WHERE group_id = $1 ORDER BY created_at ASC, id ASC',
        [id]
      );
      return toGroup(rows[0], members);
    },

    async getGroupByInviteCode(code) {
      const { rows } = await pool.query('SELECT * FROM public.groups WHERE invite_code = $1', [code]);
      if (!rows[0]) return null;
      const { rows: members } = await pool.query(
        'SELECT * FROM public.group_members WHERE group_id = $1 ORDER BY created_at ASC, id ASC',
        [rows[0].id]
      );
      return toGroup(rows[0], members);
    },

    async listGroupsForUser(userId) {
      if (!UUID_RE.test(String(userId))) return [];
      const { rows: groups } = await pool.query(
        `SELECT g.* FROM public.groups g
         INNER JOIN public.group_members gm ON gm.group_id = g.id
         WHERE gm.user_id = $1
         ORDER BY g.archived_at NULLS FIRST, g.created_at DESC`,
        [userId]
      );
      const memberMap = await loadMembersForGroups(groups.map(g => g.id));
      return groups.map(g => toGroup(g, memberMap.get(g.id) || []));
    },

    async updateGroup(id, patch) {
      if (!UUID_RE.test(String(id))) return null;
      const sets = [];
      const vals = [];
      const map = {
        title: 'title',
        description: 'description',
        category: 'category',
        currency: 'currency',
        budgetPaisa: 'budget_paisa',
        archivedAt: 'archived_at'
      };
      for (const [k, col] of Object.entries(map)) {
        if (k in patch) {
          vals.push(patch[k]);
          sets.push(`${col} = $${vals.length}`);
        }
      }
      if (sets.length) {
        vals.push(id);
        await pool.query(`UPDATE public.groups SET ${sets.join(', ')} WHERE id = $${vals.length}`, vals);
      }
      return this.getGroup(id);
    },

    async addGroupMember(groupId, { name, email = null, userId = null, role = 'MEMBER' }) {
      const { rows } = await pool.query(
        `INSERT INTO public.group_members (group_id, user_id, name, email, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [groupId, userId, name, email, role]
      );
      return toMember(rows[0]);
    },

    async updateGroupMember(groupId, memberId, patch) {
      if (!UUID_RE.test(String(memberId))) return null;
      const sets = [];
      const vals = [];
      if ('role' in patch) { vals.push(patch.role); sets.push(`role = $${vals.length}`); }
      if ('name' in patch) { vals.push(patch.name); sets.push(`name = $${vals.length}`); }
      if ('userId' in patch) { vals.push(patch.userId); sets.push(`user_id = $${vals.length}`); }
      if (!sets.length) return this.getGroup(groupId);
      vals.push(groupId, memberId);
      await pool.query(
        `UPDATE public.group_members SET ${sets.join(', ')} WHERE group_id = $${vals.length - 1} AND id = $${vals.length}`,
        vals
      );
      return this.getGroup(groupId);
    },

    async removeGroupMember(groupId, memberId) {
      await pool.query('DELETE FROM public.group_members WHERE group_id = $1 AND id = $2', [groupId, memberId]);
      return this.getGroup(groupId);
    },

    async deleteGroup(id) {
      if (!UUID_RE.test(String(id))) return;
      await pool.query('DELETE FROM public.groups WHERE id = $1', [id]);
    },

    /* ─── Exchange Rates ─── */
    async getExchangeRates() {
      const { rows } = await pool.query('SELECT currency, rate_to_pkr FROM public.exchange_rates');
      return Object.fromEntries(rows.map(r => [r.currency, Number(r.rate_to_pkr)]));
    },

    /* ─── Expenses ─── */
    async createExpense(e) {
      const { rows } = await pool.query(
        `INSERT INTO public.expenses (
          group_id, description, amount_paisa, currency, original_paisa, paid_by,
          expense_date, category, split_mode, shares, note, receipt_url, edited, created_by, fx_rate
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          e.groupId, e.description, e.amountPaisa, e.currency, e.originalPaisa, e.paidBy,
          e.date, e.category, e.splitMode, JSON.stringify(e.shares), e.note || '',
          e.receiptUrl || null, !!e.edited, e.createdBy,
          e.fxRate ?? Number((e.amountPaisa / e.originalPaisa).toFixed(4))
        ]
      );
      return toExpense(rows[0]);
    },

    async getExpense(groupId, id) {
      if (!UUID_RE.test(String(groupId)) || !UUID_RE.test(String(id))) return null;
      const { rows } = await pool.query('SELECT * FROM public.expenses WHERE id = $1 AND group_id = $2', [id, groupId]);
      return toExpense(rows[0]);
    },

    async listExpenses(groupId, f = {}) {
      const where = ['group_id = $1'];
      const vals = [groupId];
      const push = v => { vals.push(v); return `$${vals.length}`; };

      if (f.status === 'deleted') where.push('deleted_at IS NOT NULL');
      else if (!f.includeDeleted) where.push('deleted_at IS NULL');

      if (f.category) where.push(`category = ${push(f.category)}`);
      if (f.payer && UUID_RE.test(String(f.payer))) where.push(`paid_by = ${push(f.payer)}`);
      if (f.from) where.push(`expense_date >= ${push(f.from)}`);
      if (f.to) where.push(`expense_date <= ${push(f.to)}`);
      if (f.minAmount != null && Number.isFinite(f.minAmount)) where.push(`amount_paisa >= ${push(Math.round(f.minAmount * 100))}`);
      if (f.maxAmount != null && Number.isFinite(f.maxAmount)) where.push(`amount_paisa <= ${push(Math.round(f.maxAmount * 100))}`);
      if (f.q) {
        const p = push(`%${f.q}%`);
        where.push(`(description ILIKE ${p} OR note ILIKE ${p})`);
      }

      const orderMap = {
        date_desc: 'expense_date DESC, created_at DESC',
        date_asc: 'expense_date ASC, created_at ASC',
        amount_desc: 'amount_paisa DESC, created_at DESC',
        amount_asc: 'amount_paisa ASC, created_at ASC'
      };
      const orderBy = orderMap[f.sort || 'date_desc'] || orderMap.date_desc;

      if (f.paginate) {
        const page = Math.max(1, Number(f.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(f.limit) || 20));
        const offset = (page - 1) * limit;
        const limitPh = push(limit);
        const offsetPh = push(offset);
        const { rows } = await pool.query(
          `SELECT *, COUNT(*) OVER() AS total_count FROM public.expenses
           WHERE ${where.join(' AND ')}
           ORDER BY ${orderBy}
           LIMIT ${limitPh} OFFSET ${offsetPh}`,
          vals
        );
        const total = rows[0] ? Number(rows[0].total_count) : 0;
        return {
          items: rows.map(toExpense),
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit))
        };
      }

      const { rows } = await pool.query(
        `SELECT * FROM public.expenses WHERE ${where.join(' AND ')} ORDER BY ${orderBy}`,
        vals
      );
      return rows.map(toExpense);
    },

    async listExpensesForGroups(groupIds) {
      if (!groupIds.length) return [];
      const { rows } = await pool.query(
        'SELECT * FROM public.expenses WHERE group_id = ANY($1::uuid[]) AND deleted_at IS NULL ORDER BY expense_date DESC, created_at DESC',
        [groupIds]
      );
      return rows.map(toExpense);
    },

    async updateExpense(groupId, id, patch) {
      if (!UUID_RE.test(String(id))) return null;
      const sets = [];
      const vals = [];
      const map = {
        description: 'description',
        amountPaisa: 'amount_paisa',
        currency: 'currency',
        originalPaisa: 'original_paisa',
        paidBy: 'paid_by',
        date: 'expense_date',
        category: 'category',
        splitMode: 'split_mode',
        note: 'note',
        receiptUrl: 'receipt_url',
        edited: 'edited',
        fxRate: 'fx_rate',
        deletedAt: 'deleted_at',
        updatedBy: 'updated_by'
      };
      for (const [k, col] of Object.entries(map)) {
        if (k in patch) {
          vals.push(patch[k]);
          sets.push(`${col} = $${vals.length}`);
        }
      }
      if ('shares' in patch) {
        vals.push(JSON.stringify(patch.shares));
        sets.push(`shares = $${vals.length}::jsonb`);
      }
      if (!sets.length) return this.getExpense(groupId, id);
      vals.push(id, groupId);
      const { rows } = await pool.query(
        `UPDATE public.expenses SET ${sets.join(', ')} WHERE id = $${vals.length - 1} AND group_id = $${vals.length} RETURNING *`,
        vals
      );
      return toExpense(rows[0]);
    },

    async listExpenseHistory(expenseId) {
      const { rows } = await pool.query(
        'SELECT * FROM public.expense_history WHERE expense_id = $1 ORDER BY id DESC',
        [expenseId]
      );
      return rows.map(r => ({
        changedBy: r.changed_by,
        changedAt: r.changed_at,
        old: {
          description: r.old_data.description,
          amountPaisa: Number(r.old_data.amount_paisa),
          currency: r.old_data.currency,
          category: r.old_data.category,
          date: r.old_data.expense_date,
          deleted: !!r.old_data.deleted_at
        }
      }));
    },

    async purgeDeletedExpensesForMember(groupId, memberId) {
      await pool.query(
        `DELETE FROM public.expenses
         WHERE group_id = $1 AND deleted_at IS NOT NULL
           AND (paid_by = $2 OR EXISTS (
             SELECT 1 FROM jsonb_array_elements(shares) elem WHERE elem->>'member' = $2::text
           ))`,
        [groupId, memberId]
      );
    },

    /* ─── Settlements ─── */
    async createSettlement(s) {
      const { rows } = await pool.query(
        `INSERT INTO public.settlements (group_id, from_member, to_member, amount_paisa, status, note, created_by, resolved_by, resolved_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          s.groupId, s.from, s.to, s.amountPaisa, s.status || 'pending',
          s.note || '', s.createdBy, s.resolvedBy || null, s.resolvedAt || null
        ]
      );
      return toSettlement(rows[0]);
    },

    async getSettlement(groupId, id) {
      if (!UUID_RE.test(String(groupId)) || !UUID_RE.test(String(id))) return null;
      const { rows } = await pool.query('SELECT * FROM public.settlements WHERE id = $1 AND group_id = $2', [id, groupId]);
      return toSettlement(rows[0]);
    },

    async listSettlements(groupId) {
      const { rows } = await pool.query(
        'SELECT * FROM public.settlements WHERE group_id = $1 ORDER BY created_at DESC',
        [groupId]
      );
      return rows.map(toSettlement);
    },

    async listSettlementsForGroups(groupIds) {
      if (!groupIds.length) return [];
      const { rows } = await pool.query(
        'SELECT * FROM public.settlements WHERE group_id = ANY($1::uuid[]) ORDER BY created_at DESC',
        [groupIds]
      );
      return rows.map(toSettlement);
    },

    async updateSettlement(groupId, id, patch) {
      if (!UUID_RE.test(String(id))) return null;
      const sets = [];
      const vals = [];
      const map = { status: 'status', resolvedBy: 'resolved_by', resolvedAt: 'resolved_at' };
      for (const [k, col] of Object.entries(map)) {
        if (k in patch) {
          vals.push(patch[k]);
          sets.push(`${col} = $${vals.length}`);
        }
      }
      if (!sets.length) return this.getSettlement(groupId, id);
      vals.push(id, groupId);
      const { rows } = await pool.query(
        `UPDATE public.settlements SET ${sets.join(', ')} WHERE id = $${vals.length - 1} AND group_id = $${vals.length} RETURNING *`,
        vals
      );
      return toSettlement(rows[0]);
    },

    /* ─── Activity ─── */
    async addActivity(a) {
      await pool.query(
        'INSERT INTO public.activity_logs (group_id, user_id, action, message) VALUES ($1, $2, $3, $4)',
        [a.groupId, a.userId || null, a.action || 'info', a.message]
      );
    },

    async listActivity(groupId, limit = 60) {
      const { rows } = await pool.query(
        'SELECT * FROM public.activity_logs WHERE group_id = $1 ORDER BY created_at DESC LIMIT $2',
        [groupId, limit]
      );
      return rows.map(toActivity);
    },

    async listActivityForGroups(groupIds, limit = 40) {
      if (!groupIds.length) return [];
      const { rows } = await pool.query(
        'SELECT * FROM public.activity_logs WHERE group_id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT $2',
        [groupIds, limit]
      );
      return rows.map(toActivity);
    },

    async clearActivity(groupId) {
      await pool.query('DELETE FROM public.activity_logs WHERE group_id = $1', [groupId]);
    },

    /* ─── CAPTCHA Single-Use Nonces ─── */
    async consumeCaptchaNonce(nonce, expiresAt) {
      const { rows } = await pool.query(
        `INSERT INTO public.captcha_used_nonces (nonce, expires_at)
         VALUES ($1, $2)
         ON CONFLICT (nonce) DO NOTHING
         RETURNING nonce`,
        [nonce, expiresAt]
      );
      // Opportunistically clean expired nonces
      pool.query('DELETE FROM public.captcha_used_nonces WHERE expires_at < NOW()').catch(() => {});
      return rows.length > 0;
    },

    async close() {
      await pool.end();
    }
  };
}
