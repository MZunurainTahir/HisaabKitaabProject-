import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/createApp.js';
import { loadConfig } from '../src/config.js';

/**
 * API test suite. It is run twice: against the in-memory repository (fast, always runs)
 * and against a real MongoDB (mongodb-memory-server) in api.mongo.test.js.
 */
const today = new Date().toISOString().slice(0, 10);

export function apiSuite(label, makeRepo) {
  describe(`API (${label})`, () => {
    let api;
    const tokens = {};
    const ctx = {};

    const config = loadConfig({ NODE_ENV: 'test', STORE: label === 'mongo' ? 'mongo' : 'memory', JWT_SECRET: 'x'.repeat(40), BCRYPT_ROUNDS: '4' });
    const as = name => ({ Authorization: `Bearer ${tokens[name]}` });
    const post = (url, who, body) => api.post(url).set(as(who)).send(body);
    const expenseBody = (over = {}) => ({
      description: 'Chai and paratha', amount: '1000', currency: 'PKR', paidBy: ctx.m.lead, date: today, category: 'Food',
      note: '', splitMode: 'equal', participants: [ctx.m.lead, ctx.m.ann, ctx.m.vic], ...over
    });

    before(async () => {
      api = request(createApp({ repo: await makeRepo(), config }));
      for (const [u, name] of [['lead', 'Lena Leader'], ['ann', 'Ann Member'], ['vic', 'Vic Viewer'], ['eve', 'Eve Outsider']]) {
        const r = await api.post('/api/auth/register').send({ username: u, displayName: name, password: 'password123' });
        assert.equal(r.status, 201, JSON.stringify(r.body));
        tokens[u] = r.body.token;
      }
      const t = await post('/api/trips', 'lead', { title: 'Test trip' });
      ctx.trip = t.body.id;
      ctx.m = { lead: t.body.members[0].id };
      let r = await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: 'Ann', username: 'ann', role: 'member' });
      ctx.m.ann = r.body.members.find(m => m.name === 'Ann').id;
      r = await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: 'Vic', username: 'vic', role: 'viewer' });
      ctx.m.vic = r.body.members.find(m => m.name === 'Vic').id;
      r = await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: 'Gus Guest' });
      ctx.m.gus = r.body.members.find(m => m.name === 'Gus Guest').id;
    });

    describe('authentication', () => {
      it('register stores a hash and returns a token', async () => {
        const r = await api.post('/api/auth/register').send({ username: 'newbie', displayName: 'New Bie', password: 'password123' });
        assert.equal(r.status, 201);
        assert.ok(r.body.token);
        assert.equal(r.body.user.password, undefined);
        assert.equal(r.body.user.passwordHash, undefined);
      });
      it('duplicate username -> 409', async () => {
        const r = await api.post('/api/auth/register').send({ username: 'LEAD', displayName: 'Dup', password: 'password123' });
        assert.equal(r.status, 409);
      });
      it('short password -> 422', async () => {
        const r = await api.post('/api/auth/register').send({ username: 'weak1', displayName: 'Weak', password: 'short' });
        assert.equal(r.status, 422);
      });
      it('login works, wrong password -> 401', async () => {
        assert.equal((await api.post('/api/auth/login').send({ username: 'ann', password: 'password123' })).status, 200);
        const bad = await api.post('/api/auth/login').send({ username: 'ann', password: 'nope-nope' });
        assert.equal(bad.status, 401);
        assert.equal(bad.body.error.code, 'invalid_credentials');
      });
      it('NoSQL injection object in login is rejected (422), not executed', async () => {
        const r = await api.post('/api/auth/login').send({ username: { $gt: '' }, password: { $gt: '' } });
        assert.equal(r.status, 422);
      });
      it('no token / forged token -> 401', async () => {
        assert.equal((await api.get('/api/trips')).status, 401);
        assert.equal((await api.get('/api/trips').set('Authorization', 'Bearer abc.def.ghi')).status, 401);
      });
    });

    describe('trips and access', () => {
      it('lists only my trips', async () => {
        const mine = await api.get('/api/trips').set(as('ann'));
        assert.equal(mine.body.trips.length, 1);
        assert.equal(mine.body.trips[0].myRole, 'member');
        assert.equal((await api.get('/api/trips').set(as('eve'))).body.trips.length, 0);
      });
      it('a non-member cannot see the trip (404) or its data', async () => {
        assert.equal((await api.get(`/api/trips/${ctx.trip}`).set(as('eve'))).status, 404);
        assert.equal((await api.get(`/api/trips/${ctx.trip}/expenses`).set(as('eve'))).status, 404);
        assert.equal((await post(`/api/trips/${ctx.trip}/expenses`, 'eve', expenseBody())).status, 404);
      });
      it('malformed trip id -> 400', async () => {
        assert.equal((await api.get('/api/trips/not-an-id').set(as('lead'))).status, 400);
      });
      it('only the leader can rename / set budget; members get 403', async () => {
        assert.equal((await api.patch(`/api/trips/${ctx.trip}`).set(as('ann')).send({ budget: '5000' })).status, 403);
        const ok = await api.patch(`/api/trips/${ctx.trip}`).set(as('lead')).send({ budget: '90000' });
        assert.equal(ok.status, 200);
        assert.equal(ok.body.budgetPaisa, 9000000);
      });
      it('demo trip can be created for a new user', async () => {
        const r = await post('/api/trips', 'eve', { title: 'Eve demo', demo: true });
        assert.equal(r.status, 201);
        const s = await api.get(`/api/trips/${r.body.id}/summary`).set(as('eve'));
        assert.equal(s.body.expenseCount, 7);
        assert.equal(s.body.members.reduce((t, m) => t + m.net, 0), 0);
        assert.equal((await api.delete(`/api/trips/${r.body.id}`).set(as('eve'))).status, 204);
      });
    });

    describe('expenses: validation', () => {
      const cases = [
        ['short description', { description: 'ab' }],
        ['negative amount', { amount: '-5' }],
        ['text amount', { amount: 'abc' }],
        ['future date', { date: '2099-01-01' }],
        ['impossible date', { date: '2026-02-31' }],
        ['payer not in trip', { paidBy: 'a'.repeat(24) }],
        ['unknown category', { category: 'Hacking' }],
        ['percentages not 100', { splitMode: 'percent', values: { __lead: '50', __ann: '30', __vic: '10' } }],
        ['exact amounts do not add up', { splitMode: 'exact', values: { __lead: '300', __ann: '300', __vic: '300' } }],
        ['nobody selected', { participants: [] }],
        ['unknown extra field', { isAdmin: true }]
      ];
      for (const [name, over] of cases) {
        it(`${name} -> 422 and nothing is saved`, async () => {
          const body = expenseBody(over);
          if (body.values) body.values = { [ctx.m.lead]: body.values.__lead, [ctx.m.ann]: body.values.__ann, [ctx.m.vic]: body.values.__vic };
          const before = (await api.get(`/api/trips/${ctx.trip}/expenses`).set(as('lead'))).body.count;
          const r = await post(`/api/trips/${ctx.trip}/expenses`, 'lead', body);
          assert.equal(r.status, 422, JSON.stringify(r.body));
          assert.equal(r.body.error.code, 'validation_error');
          assert.equal((await api.get(`/api/trips/${ctx.trip}/expenses`).set(as('lead'))).body.count, before);
        });
      }
      it('malformed JSON -> 400', async () => {
        const r = await api.post(`/api/trips/${ctx.trip}/expenses`).set(as('lead')).set('Content-Type', 'application/json').send('{"bad":');
        assert.equal(r.status, 400);
      });
    });

    describe('expenses: create, update, delete, ownership', () => {
      it('creates with server-computed shares (Rs 1000 / 3)', async () => {
        const r = await post(`/api/trips/${ctx.trip}/expenses`, 'ann', expenseBody({ paidBy: ctx.m.ann }));
        assert.equal(r.status, 201, JSON.stringify(r.body));
        assert.equal(r.body.shares.reduce((s, x) => s + x.paisa, 0), 100000);
        assert.equal(Math.max(...r.body.shares.map(x => x.paisa)), 33334);
        assert.equal(r.body.createdByMe, true);
        ctx.annExpense = r.body.id;
      });
      it('viewer cannot create -> 403', async () => {
        assert.equal((await post(`/api/trips/${ctx.trip}/expenses`, 'vic', expenseBody())).status, 403);
      });
      it('creator can update (200) and the row is flagged edited', async () => {
        const r = await api.put(`/api/trips/${ctx.trip}/expenses/${ctx.annExpense}`).set(as('ann'))
          .send(expenseBody({ description: 'Chai corrected', amount: '1200', paidBy: ctx.m.ann }));
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(r.body.amountPaisa, 120000);
        assert.equal(r.body.edited, true);
      });
      it("a member cannot edit or delete someone else's expense -> 403", async () => {
        const leadsExpense = (await post(`/api/trips/${ctx.trip}/expenses`, 'lead', expenseBody({ description: 'Leader fuel' }))).body.id;
        ctx.leadExpense = leadsExpense;
        assert.equal((await api.put(`/api/trips/${ctx.trip}/expenses/${leadsExpense}`).set(as('ann')).send(expenseBody())).status, 403);
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/expenses/${leadsExpense}`).set(as('ann'))).status, 403);
        const still = await api.get(`/api/trips/${ctx.trip}/expenses/${leadsExpense}`).set(as('ann'));
        assert.equal(still.status, 200);
        assert.equal(still.body.canModify, false);
      });
      it("the leader can edit a member's expense", async () => {
        const r = await api.put(`/api/trips/${ctx.trip}/expenses/${ctx.annExpense}`).set(as('lead')).send(expenseBody({ description: 'Leader fixed it' }));
        assert.equal(r.status, 200);
      });
      it('viewer cannot delete -> 403', async () => {
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/expenses/${ctx.annExpense}`).set(as('vic'))).status, 403);
      });
      it('delete, then restore (undo)', async () => {
        const n0 = (await api.get(`/api/trips/${ctx.trip}/expenses`).set(as('ann'))).body.count;
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/expenses/${ctx.annExpense}`).set(as('ann'))).status, 200);
        assert.equal((await api.get(`/api/trips/${ctx.trip}/expenses`).set(as('ann'))).body.count, n0 - 1);
        assert.equal((await api.get(`/api/trips/${ctx.trip}/expenses/${ctx.annExpense}`).set(as('ann'))).status, 404);
        assert.equal((await post(`/api/trips/${ctx.trip}/expenses/${ctx.annExpense}/restore`, 'ann', {})).status, 200);
        assert.equal((await api.get(`/api/trips/${ctx.trip}/expenses`).set(as('ann'))).body.count, n0);
      });
      it('repeat copies an expense dated today', async () => {
        const r = await post(`/api/trips/${ctx.trip}/expenses/${ctx.leadExpense}/repeat`, 'ann', {});
        assert.equal(r.status, 201);
        assert.equal(r.body.date, today);
        assert.equal(r.body.createdByMe, true);
      });
      it('an expense id from another trip is "not found"', async () => {
        const other = await post('/api/trips', 'eve', { title: 'Eves own trip' });
        assert.equal((await api.get(`/api/trips/${other.body.id}/expenses/${ctx.annExpense}`).set(as('eve'))).status, 404);
      });
    });

    describe('search, filter and summary', () => {
      it('filters by text, category, payer and sorts', async () => {
        await post(`/api/trips/${ctx.trip}/expenses`, 'lead', expenseBody({ description: 'Skardu hotel', amount: '9000', category: 'Stay', date: '2026-10-20' }));
        const get = q => api.get(`/api/trips/${ctx.trip}/expenses${q}`).set(as('lead'));
        assert.equal((await get('?q=skardu')).body.count, 1);
        assert.equal((await get('?q=SKARDU')).body.count, 1);
        assert.equal((await get('?category=Stay')).body.count, 1);
        assert.equal((await get(`?payer=${ctx.m.ann}`)).body.expenses.every(e => e.paidBy === ctx.m.ann), true);
        const asc = (await get('?sort=amount_asc')).body.expenses.map(e => e.amountPaisa);
        assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
        assert.equal((await get('?from=2026-10-19&to=2026-10-21')).body.count, 1);
        assert.equal((await get('?q=.*')).body.count, 0); // regex characters are escaped
      });
      it('bad filter value -> 422', async () => {
        assert.equal((await api.get(`/api/trips/${ctx.trip}/expenses?category=Nope`).set(as('lead'))).status, 422);
      });
      it('summary: zero-sum balances, totals and categories', async () => {
        const s = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('vic'))).body;
        assert.equal(s.members.reduce((t, m) => t + m.net, 0), 0);
        assert.equal(s.totalPaisa, s.byCategory.reduce((t, c) => t + c.totalPaisa, 0));
        assert.ok(s.debts.length > 0);
      });
    });

    describe('members and roles', () => {
      it('non-leader cannot add or change members -> 403', async () => {
        assert.equal((await post(`/api/trips/${ctx.trip}/members`, 'ann', { name: 'Zed' })).status, 403);
        assert.equal((await api.patch(`/api/trips/${ctx.trip}/members/${ctx.m.ann}`).set(as('ann')).send({ role: 'leader' })).status, 403);
      });
      it('duplicate name (any case) -> 409; bad characters -> 422; unknown username -> 422', async () => {
        assert.equal((await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: 'ann' })).status, 409);
        assert.equal((await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: '<b>x</b>' })).status, 422);
        assert.equal((await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: 'Newb', username: 'ghost999' })).status, 422);
      });
      it('cannot remove a member who is in expenses -> 409', async () => {
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/members/${ctx.m.ann}`).set(as('lead'))).status, 409);
      });
      it('an unused guest can be removed', async () => {
        const r = await post(`/api/trips/${ctx.trip}/members`, 'lead', { name: 'Temp Guest' });
        const id = r.body.members.find(m => m.name === 'Temp Guest').id;
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/members/${id}`).set(as('lead'))).status, 200);
      });
      it('the last leader cannot be demoted', async () => {
        const r = await api.patch(`/api/trips/${ctx.trip}/members/${ctx.m.lead}`).set(as('lead')).send({ role: 'member' });
        assert.equal(r.status, 409);
      });
      it('promoting a member to leader changes what they may do', async () => {
        const t = await post('/api/trips', 'eve', { title: 'Role test trip' });
        const r = await post(`/api/trips/${t.body.id}/members`, 'eve', { name: 'Ann2', username: 'ann', role: 'member' });
        assert.equal((await api.patch(`/api/trips/${t.body.id}`).set(as('ann')).send({ title: 'Hijack' })).status, 403);
        const annId = r.body.members.find(m => m.name === 'Ann2').id;
        await api.patch(`/api/trips/${t.body.id}/members/${annId}`).set(as('eve')).send({ role: 'leader' });
        assert.equal((await api.patch(`/api/trips/${t.body.id}`).set(as('ann')).send({ title: 'Now allowed' })).status, 200);
      });
    });

    describe('payments (confirm / reject workflow)', () => {
      it('payer proposes, nothing changes until the receiver confirms', async () => {
        const before = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('ann'))).body;
        const annNet = before.members.find(m => m.id === ctx.m.ann).net;
        const r = await post(`/api/trips/${ctx.trip}/settlements`, 'ann', { from: ctx.m.ann, to: ctx.m.lead, amountPaisa: 50000 });
        assert.equal(r.status, 201, JSON.stringify(r.body));
        assert.equal(r.body.status, 'pending');
        ctx.pay = r.body.id;
        const mid = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('ann'))).body;
        assert.equal(mid.members.find(m => m.id === ctx.m.ann).net, annNet);
        assert.equal(mid.pendingSettlements, 1);
      });
      it('cannot propose a payment on behalf of someone else -> 403; viewer -> 403', async () => {
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements`, 'ann', { from: ctx.m.lead, to: ctx.m.ann, amountPaisa: 100 })).status, 403);
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements`, 'vic', { from: ctx.m.vic, to: ctx.m.lead, amountPaisa: 100 })).status, 403);
      });
      it('paying yourself / bad amount -> 422', async () => {
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements`, 'ann', { from: ctx.m.ann, to: ctx.m.ann, amountPaisa: 100 })).status, 422);
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements`, 'ann', { from: ctx.m.ann, to: ctx.m.lead, amountPaisa: -5 })).status, 422);
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements`, 'ann', { from: ctx.m.ann, to: ctx.m.lead, amountPaisa: 1.5 })).status, 422);
      });
      it('the payer cannot confirm their own payment -> 403', async () => {
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements/${ctx.pay}/confirm`, 'ann', {})).status, 403);
      });
      it('the receiver confirms -> balances change; a second confirm -> 409', async () => {
        const before = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('lead'))).body;
        const r = await post(`/api/trips/${ctx.trip}/settlements/${ctx.pay}/confirm`, 'lead', {});
        assert.equal(r.status, 200);
        assert.equal(r.body.status, 'confirmed');
        const after = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('lead'))).body;
        assert.equal(after.members.find(m => m.id === ctx.m.ann).net, before.members.find(m => m.id === ctx.m.ann).net + 50000);
        assert.equal(after.members.reduce((t, m) => t + m.net, 0), 0);
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements/${ctx.pay}/confirm`, 'lead', {})).status, 409);
      });
      it('reject keeps balances unchanged', async () => {
        const p = await post(`/api/trips/${ctx.trip}/settlements`, 'ann', { from: ctx.m.ann, to: ctx.m.lead, amountPaisa: 7777 });
        const before = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('lead'))).body;
        assert.equal((await post(`/api/trips/${ctx.trip}/settlements/${p.body.id}/reject`, 'lead', {})).body.status, 'rejected');
        const after = (await api.get(`/api/trips/${ctx.trip}/summary`).set(as('lead'))).body;
        assert.deepEqual(after.members.map(m => m.net), before.members.map(m => m.net));
      });
    });

    describe('activity, docs and errors', () => {
      it('activity log records changes; only the leader may clear it', async () => {
        const a = await api.get(`/api/trips/${ctx.trip}/activity`).set(as('vic'));
        assert.equal(a.status, 200);
        assert.ok(a.body.activity.length > 3);
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/activity`).set(as('ann'))).status, 403);
        assert.equal((await api.delete(`/api/trips/${ctx.trip}/activity`).set(as('lead'))).status, 204);
      });
      it('returns top expenses and category totals', async () => {
        const top = await api.get(`/api/trips/${ctx.trip}/top-expenses`).set(as('lead'));
        assert.equal(top.status, 200);
        const amounts = top.body.expenses.map(e => e.amountPaisa);
        assert.ok(amounts.length > 0 && amounts.length <= 5);
        assert.deepEqual(amounts, [...amounts].sort((a, b) => b - a));
        const cat = await api.get(`/api/trips/${ctx.trip}/category-totals`).set(as('lead'));
        assert.equal(cat.status, 200);
        assert.ok(Object.values(cat.body.totals).every(v => v > 0));
      });
      it('health and docs are public', async () => {
        assert.equal((await api.get('/api/health')).body.status, 'ok');
        assert.ok((await api.get('/api/docs')).body.endpoints.length > 20);
      });
      it('unknown API route -> JSON 404', async () => {
        const r = await api.get('/api/nope');
        assert.equal(r.status, 404);
        assert.equal(r.body.error.code, 'not_found');
      });
      it('responses never contain password hashes', async () => {
        const r = await api.get(`/api/trips/${ctx.trip}`).set(as('lead'));
        assert.ok(!JSON.stringify(r.body).includes('passwordHash'));
        assert.ok(!JSON.stringify(r.body).includes('$2'));
      });
    });
  });
}
