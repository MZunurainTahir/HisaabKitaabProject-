import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/createApp.js';
import { loadConfig } from '../src/config.js';

const today = new Date().toISOString().slice(0, 10);

function solveSvgChallenge(svg) {
  const text = (svg.match(/<text[^>]*>([^<]+)<\/text>/g) || [])
    .map(el => el.replace(/<[^>]+>/g, ''))
    .join('');
  const m = /^(\d+)\s*([+-])\s*(\d+)/.exec(text);
  if (!m) throw new Error(`Could not parse SVG CAPTCHA expression: ${text}`);
  return m[2] === '+' ? String(Number(m[1]) + Number(m[3])) : String(Number(m[1]) - Number(m[3]));
}

export function apiSuite(label, makeRepo) {
  describe(`API (${label})`, () => {
    let api;
    const tokens = {};
    const ctx = {};

    const config = loadConfig({
      NODE_ENV: 'test',
      STORE: label === 'postgres' ? 'postgres' : 'memory',
      JWT_SECRET: 'x'.repeat(40),
      BCRYPT_ROUNDS: '4',
      DISABLE_RATE_LIMIT: '1'
    });

    const as = name => ({ Authorization: `Bearer ${tokens[name]}` });
    const post = (url, who, body) => api.post(url).set(as(who)).send(body);

    async function getSolvedCaptcha() {
      const r = await api.get('/api/auth/captcha');
      assert.equal(r.status, 200);
      return { captchaToken: r.body.token, captchaAnswer: solveSvgChallenge(r.body.svg) };
    }

    const expenseBody = (over = {}) => ({
      description: 'Chai and paratha',
      amount: '1000',
      currency: 'PKR',
      paidBy: ctx.m.owner,
      date: today,
      category: 'Food',
      note: '',
      splitMode: 'equal',
      participants: [ctx.m.owner, ctx.m.ann, ctx.m.vic],
      ...over
    });

    before(async () => {
      api = request(createApp({ repo: await makeRepo(), config }));
      const people = [
        ['owner', 'Lena', 'Leader', 'owner@hk.app'],
        ['admin', 'Tariq', 'Admin', 'admin@hk.app'],
        ['ann', 'Ann', 'Member', 'ann@hk.app'],
        ['vic', 'Vic', 'Viewer', 'vic@hk.app'],
        ['eve', 'Eve', 'Outsider', 'eve@hk.app']
      ];
      for (const [key, firstName, lastName, email] of people) {
        const cap = await getSolvedCaptcha();
        const r = await api.post('/api/auth/register').send({
          firstName,
          lastName,
          email,
          password: 'Password@123',
          confirmPassword: 'Password@123',
          dob: '1998-04-12',
          termsAccepted: true,
          ...cap
        });
        assert.equal(r.status, 201, JSON.stringify(r.body));
        tokens[key] = r.body.token;
      }

      const g = await post('/api/groups', 'owner', { title: 'Test Expedition', category: 'Trips', budget: '90000' });
      assert.equal(g.status, 201);
      ctx.group = g.body.id;
      ctx.inviteCode = g.body.inviteCode;
      ctx.m = { owner: g.body.members[0].id };

      let r = await post(`/api/groups/${ctx.group}/members`, 'owner', { name: 'Tariq', email: 'admin@hk.app', role: 'ADMIN' });
      ctx.m.admin = r.body.members.find(m => m.name === 'Tariq').id;

      r = await post(`/api/groups/${ctx.group}/members`, 'owner', { name: 'Ann', email: 'ann@hk.app', role: 'MEMBER' });
      ctx.m.ann = r.body.members.find(m => m.name === 'Ann').id;

      r = await post(`/api/groups/${ctx.group}/members`, 'owner', { name: 'Vic', email: 'vic@hk.app', role: 'VIEWER' });
      ctx.m.vic = r.body.members.find(m => m.name === 'Vic').id;

      r = await post(`/api/groups/${ctx.group}/members`, 'owner', { name: 'Gus Guest', role: 'MEMBER' });
      ctx.m.gus = r.body.members.find(m => m.name === 'Gus Guest').id;
    });

    describe('authentication & security hardening', () => {
      it('rejects registration with invalid or missing CAPTCHA', async () => {
        const cap = await api.get('/api/auth/captcha');
        const r = await api.post('/api/auth/register').send({
          firstName: 'Bot',
          lastName: 'User',
          email: 'bot@hk.app',
          password: 'Password@123',
          confirmPassword: 'Password@123',
          dob: '1995-01-01',
          termsAccepted: true,
          captchaToken: cap.body.token,
          captchaAnswer: '99999'
        });
        assert.equal(r.status, 422);
        assert.ok(r.body.error);
      });

      it('prevents CAPTCHA replay attacks (single-use nonce)', async () => {
        const cap = await getSolvedCaptcha();
        const r1 = await api.post('/api/auth/login').send({ email: 'ann@hk.app', password: 'Password@123', ...cap });
        assert.equal(r1.status, 200);
        const r2 = await api.post('/api/auth/login').send({ email: 'ann@hk.app', password: 'Password@123', ...cap });
        assert.equal(r2.status, 422);
      });

      it('rejects underage DOB (<13) and future DOB', async () => {
        const cap1 = await getSolvedCaptcha();
        const future = await api.post('/api/auth/register').send({
          firstName: 'Future', lastName: 'Kid', email: 'future@hk.app',
          password: 'Password@123', confirmPassword: 'Password@123', dob: '2099-01-01', termsAccepted: true, ...cap1
        });
        assert.equal(future.status, 422);

        const cap2 = await getSolvedCaptcha();
        const young = await api.post('/api/auth/register').send({
          firstName: 'Young', lastName: 'Kid', email: 'young@hk.app',
          password: 'Password@123', confirmPassword: 'Password@123', dob: '2020-01-01', termsAccepted: true, ...cap2
        });
        assert.equal(young.status, 422);
      });

      it('rejects weak password and duplicate email (normalized lowercase)', async () => {
        const cap1 = await getSolvedCaptcha();
        const weak = await api.post('/api/auth/register').send({
          firstName: 'Weak', lastName: 'Pass', email: 'weak@hk.app',
          password: 'password123', confirmPassword: 'password123', dob: '1995-01-01', termsAccepted: true, ...cap1
        });
        assert.equal(weak.status, 422);

        const cap2 = await getSolvedCaptcha();
        const dup = await api.post('/api/auth/register').send({
          firstName: 'Dup', lastName: 'User', email: 'OWNER@HK.APP',
          password: 'Password@123', confirmPassword: 'Password@123', dob: '1995-01-01', termsAccepted: true, ...cap2
        });
        assert.equal(dup.status, 409);
      });

      it('rejects SQLi/NoSQLi operator objects in login (422) and locks account after 5 failures', async () => {
        const r = await api.post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' }, captchaToken: 'x' });
        assert.equal(r.status, 422);

        const cap0 = await getSolvedCaptcha();
        await api.post('/api/auth/register').send({
          firstName: 'Lock', lastName: 'Test', email: 'lock@hk.app',
          password: 'Password@123', confirmPassword: 'Password@123', dob: '1995-01-01', termsAccepted: true, ...cap0
        });
        for (let i = 0; i < 5; i++) {
          const c = await getSolvedCaptcha();
          const bad = await api.post('/api/auth/login').send({ email: 'lock@hk.app', password: 'Wrong@123', ...c });
          assert.equal(bad.status, 401);
        }
        const c6 = await getSolvedCaptcha();
        const locked = await api.post('/api/auth/login').send({ email: 'lock@hk.app', password: 'Password@123', ...c6 });
        assert.equal(locked.status, 429);
      });

      it('forged or missing JWT returns 401', async () => {
        assert.equal((await api.get('/api/groups')).status, 401);
        assert.equal((await api.get('/api/groups').set('Authorization', 'Bearer bad.jwt.sig')).status, 401);
      });
    });

    describe('RBAC & IDOR protection', () => {
      it('non-member cannot view group, expenses, summary, or add expenses (404)', async () => {
        assert.equal((await api.get(`/api/groups/${ctx.group}`).set(as('eve'))).status, 404);
        assert.equal((await api.get(`/api/groups/${ctx.group}/expenses`).set(as('eve'))).status, 404);
        assert.equal((await api.get(`/api/groups/${ctx.group}/summary`).set(as('eve'))).status, 404);
        assert.equal((await post(`/api/groups/${ctx.group}/expenses`, 'eve', expenseBody())).status, 404);
      });

      it('malformed UUID returns 400', async () => {
        assert.equal((await api.get('/api/groups/not-a-uuid').set(as('owner'))).status, 400);
      });

      it('VIEWER is strictly read-only (403 on write)', async () => {
        assert.equal((await post(`/api/groups/${ctx.group}/expenses`, 'vic', expenseBody())).status, 403);
      });

      it('MEMBER cannot edit another member expense, ADMIN & OWNER can', async () => {
        const created = await post(`/api/groups/${ctx.group}/expenses`, 'owner', expenseBody());
        assert.equal(created.status, 201);
        const expId = created.body.id;

        assert.equal((await api.put(`/api/groups/${ctx.group}/expenses/${expId}`).set(as('ann')).send(expenseBody({ amount: '1200' }))).status, 403);
        assert.equal((await api.put(`/api/groups/${ctx.group}/expenses/${expId}`).set(as('admin')).send(expenseBody({ amount: '1200' }))).status, 200);
      });

      it('ADMIN cannot delete group or modify OWNER role', async () => {
        assert.equal((await api.delete(`/api/groups/${ctx.group}`).set(as('admin'))).status, 403);
        assert.equal((await api.patch(`/api/groups/${ctx.group}/members/${ctx.m.owner}`).set(as('admin')).send({ role: 'MEMBER' })).status, 403);
      });

      it('invite link allows joining group cleanly', async () => {
        const preview = await api.get(`/api/groups/invite/${ctx.inviteCode}`).set(as('eve'));
        assert.equal(preview.status, 200);
        assert.equal(preview.body.alreadyMember, false);

        const joined = await post(`/api/groups/join/${ctx.inviteCode}`, 'eve', {});
        assert.equal(joined.status, 201);
        assert.equal(joined.body.myRole, 'MEMBER');

        const nowVisible = await api.get(`/api/groups/${ctx.group}`).set(as('eve'));
        assert.equal(nowVisible.status, 200);
      });
    });

    describe('expenses, settlements, dashboard & pagination', () => {
      it('creates, paginates, soft-deletes, restores, and exports CSV', async () => {
        const p1 = await post(`/api/groups/${ctx.group}/expenses`, 'ann', expenseBody({ description: 'Biryani Lunch', amount: '1500' }));
        assert.equal(p1.status, 201);

        const list = await api.get(`/api/groups/${ctx.group}/expenses?page=1&limit=1&q=Biryani`).set(as('ann'));
        assert.equal(list.status, 200);
        assert.equal(list.body.total, 1);
        assert.equal(list.body.expenses.length, 1);

        const del = await api.delete(`/api/groups/${ctx.group}/expenses/${p1.body.id}`).set(as('ann'));
        assert.equal(del.status, 200);

        const restore = await post(`/api/groups/${ctx.group}/expenses/${p1.body.id}/restore`, 'ann', {});
        assert.equal(restore.status, 200);

        const csv = await api.get(`/api/groups/${ctx.group}/export.csv`).set(as('ann'));
        assert.equal(csv.status, 200);
        assert.match(csv.text, /Biryani Lunch/);
      });

      it('keeps history of edits and deletes', async () => {
        const url = `/api/groups/${ctx.group}/expenses`;
        const made = await post(url, 'owner', expenseBody({ description: 'History check' }));
        const one = `${url}/${made.body.id}`;
        await api.put(one).set(as('owner')).send(expenseBody({ description: 'History edited' }));
        await api.delete(one).set(as('owner'));
        const r = await api.get(`${one}/history`).set(as('owner'));
        assert.equal(r.status, 200);
        assert.equal(r.body.history.length, 2);
        assert.equal(r.body.history[1].old.description, 'History check');
      });

      it('proposes and confirms settlement and updates executive dashboard', async () => {
        const prop = await post(`/api/groups/${ctx.group}/settlements`, 'ann', {
          from: ctx.m.ann,
          to: ctx.m.owner,
          amountPaisa: 30000,
          note: 'Bank transfer'
        });
        assert.equal(prop.status, 201);
        assert.equal(prop.body.status, 'pending');

        // Payer cannot confirm their own payment to someone else
        assert.equal((await post(`/api/groups/${ctx.group}/settlements/${prop.body.id}/confirm`, 'ann', {})).status, 403);

        // Receiver confirms
        const conf = await post(`/api/groups/${ctx.group}/settlements/${prop.body.id}/confirm`, 'owner', {});
        assert.equal(conf.status, 200);
        assert.equal(conf.body.status, 'confirmed');

        // Executive dashboard works
        const dash = await api.get('/api/dashboard').set(as('owner'));
        assert.equal(dash.status, 200);
        assert.ok(dash.body.kpis);
        assert.ok(Array.isArray(dash.body.spendingByCategory));
      });
    });
  });
}
