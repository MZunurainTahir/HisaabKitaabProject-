import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSummary, simplifyDebts } from '../src/lib/balances.js';
import { rs, toPaisa } from '../src/lib/money.js';
import { can } from '../src/lib/permissions.js';
import { computeShares, equalSplit } from '../src/lib/splits.js';
import { strongPasswordSchema, validateDobString } from '../src/schemas.js';

const roster = [{ id: 'a', name: 'Ali' }, { id: 'b', name: 'Bilal' }, { id: 'c', name: 'Cara' }];
const sum = shares => shares.reduce((s, x) => s + x.paisa, 0);

describe('money', () => {
  it('parses rupees to paisa without floating point error', () => {
    assert.equal(toPaisa('0.1', 'x') + toPaisa('0.2', 'x'), 30);
    assert.equal(toPaisa('7800', 'x'), 780000);
    assert.equal(toPaisa(12.5, 'x'), 1250);
  });
  it('rejects bad amounts', () => {
    for (const bad of ['', 'abc', '-5', '0', '1.234', '99999999999', null, {}]) {
      assert.throws(() => toPaisa(bad, 'Amount'), /Amount/, String(bad));
    }
  });
  it('formats with Indian grouping', () => {
    assert.equal(rs(2400000), 'Rs 24,000.00');
    assert.equal(rs(10000000), 'Rs 1,00,000.00');
    assert.equal(rs(-505), '-Rs 5.05');
  });
});

describe('split engine', () => {
  it('equal split keeps every paisa (Rs 1000 / 3)', () => {
    const s = equalSplit(100000, ['a', 'b', 'c']);
    assert.deepEqual(s.map(x => x.paisa), [33334, 33333, 33333]);
    assert.equal(sum(s), 100000);
  });
  it('percent split sums to the total even with rounding', () => {
    const s = computeShares('percent', 100001, ['a', 'b', 'c'], { a: '33.33', b: '33.33', c: '33.34' }, roster);
    assert.equal(sum(s), 100001);
  });
  it('weighted shares sum to the total', () => {
    const s = computeShares('shares', 100000, ['a', 'b', 'c'], { a: '1', b: '2', c: '3' }, roster);
    assert.equal(sum(s), 100000);
    assert.equal(s[2].paisa, 50000);
  });
  it('exact split must match the bill', () => {
    assert.throws(() => computeShares('exact', 1000, ['a', 'b'], { a: '4', b: '5' }, roster), /short by Rs 1.00/);
    assert.equal(sum(computeShares('exact', 900, ['a', 'b'], { a: '4', b: '5' }, roster)), 900);
  });
  it('percent must total 100', () => {
    assert.throws(() => computeShares('percent', 1000, ['a', 'b'], { a: '50', b: '30' }, roster), /80\.0%/);
  });
  it('rejects empty and unknown participants', () => {
    assert.throws(() => computeShares('equal', 1000, [], {}, roster), /at least one/);
    assert.throws(() => computeShares('equal', 1000, ['zzz'], {}, roster), /Unknown member/);
  });
  it('property: equal split always sums to the total', () => {
    for (let t = 1; t < 500; t += 7) {
      for (let n = 1; n <= 3; n++) {
        assert.equal(sum(equalSplit(t, roster.slice(0, n).map(m => m.id))), t);
      }
    }
  });
});

describe('balances & debt simplification', () => {
  const group = { budgetPaisa: 100000, members: roster };
  const e = (paidBy, amountPaisa, shares) => ({
    id: paidBy + amountPaisa, paidBy, amountPaisa, shares, category: 'Food', date: '2026-10-24', description: 'x'
  });

  it('net balances always add up to zero', () => {
    const exp = [e('a', 30000, equalSplit(30000, ['a', 'b', 'c'])), e('b', 10001, equalSplit(10001, ['a', 'b']))];
    const s = buildSummary(group, exp, []);
    assert.equal(s.members.reduce((t, m) => t + m.net, 0), 0);
    assert.equal(s.totalPaisa, 40001);
  });
  it('only CONFIRMED settlements change balances', () => {
    const exp = [e('a', 30000, equalSplit(30000, ['a', 'b', 'c']))];
    const pending = buildSummary(group, exp, [{ status: 'pending', from: 'b', to: 'a', amountPaisa: 10000 }]);
    assert.equal(pending.members.find(m => m.id === 'b').net, -10000);
    assert.equal(pending.pendingSettlements, 1);
    const done = buildSummary(group, exp, [{ status: 'confirmed', from: 'b', to: 'a', amountPaisa: 10000 }]);
    assert.equal(done.members.find(m => m.id === 'b').net, 0);
    assert.equal(done.members.find(m => m.id === 'a').net, 10000);
  });
  it('simplified debts settle everybody in minimum transfers', () => {
    const debts = simplifyDebts({ a: 5000, b: -3000, c: -2000 });
    assert.deepEqual(debts, [{ from: 'b', to: 'a', amount: 3000 }, { from: 'c', to: 'a', amount: 2000 }]);
  });
  it('budget percentage', () => {
    assert.equal(buildSummary(group, [e('a', 50000, equalSplit(50000, ['a']))], []).budgetUsedPercent, 50);
  });
});

describe('auth validation helpers (DOB & password policy)', () => {
  it('rejects future, invalid calendar, and underage (<13) DOBs', () => {
    assert.ok(validateDobString('2099-01-01', 13));
    assert.ok(validateDobString('2020-02-30', 13));
    const now = new Date();
    const tenYearsAgo = `${now.getUTCFullYear() - 10}-01-01`;
    assert.match(validateDobString(tenYearsAgo, 13), /at least 13/);
    assert.equal(validateDobString('2000-05-15', 13), null);
  });
  it('enforces strong password policy (8+ chars, upper, lower, number, symbol)', () => {
    assert.equal(strongPasswordSchema.safeParse('weakpass').success, false);
    assert.equal(strongPasswordSchema.safeParse('Weakpass1').success, false);
    assert.equal(strongPasswordSchema.safeParse('WEAK@123').success, false);
    assert.equal(strongPasswordSchema.safeParse('Strong@123').success, true);
  });
});

describe('permission matrix (OWNER, ADMIN, MEMBER, VIEWER)', () => {
  const owner = { id: 'O', role: 'OWNER' };
  const admin = { id: 'A', role: 'ADMIN' };
  const member = { id: 'M', role: 'MEMBER' };
  const viewer = { id: 'V', role: 'VIEWER' };

  it('non-members can do nothing', () => assert.equal(can(null, 'group:read'), false));
  it('everyone in the group can read', () => [owner, admin, member, viewer].forEach(m => assert.equal(can(m, 'group:read'), true)));
  it('only OWNER can delete group; OWNER & ADMIN can update/archive', () => {
    assert.equal(can(owner, 'group:delete'), true);
    assert.equal(can(admin, 'group:delete'), false);
    assert.equal(can(member, 'group:delete'), false);
    assert.equal(can(admin, 'group:update'), true);
    assert.equal(can(member, 'group:update'), false);
  });
  it('ADMIN cannot modify OWNER or promote to OWNER/ADMIN', () => {
    assert.equal(can(admin, 'members:manage', { targetRole: 'MEMBER', newRole: 'VIEWER' }), true);
    assert.equal(can(admin, 'members:manage', { targetRole: 'OWNER' }), false);
    assert.equal(can(admin, 'members:manage', { newRole: 'ADMIN' }), false);
    assert.equal(can(owner, 'members:manage', { newRole: 'ADMIN' }), true);
  });
  it('viewers cannot create expenses', () => {
    assert.equal(can(viewer, 'expense:create'), false);
    assert.equal(can(member, 'expense:create'), true);
  });
  it('members modify only their own expenses; OWNER/ADMIN any', () => {
    assert.equal(can(member, 'expense:modify', { createdBy: 'u1' }, 'u1'), true);
    assert.equal(can(member, 'expense:modify', { createdBy: 'u2' }, 'u1'), false);
    assert.equal(can(admin, 'expense:modify', { createdBy: 'u2' }, 'u1'), true);
    assert.equal(can(owner, 'expense:modify', { createdBy: 'u2' }, 'u1'), true);
    assert.equal(can(viewer, 'expense:modify', { createdBy: 'u1' }, 'u1'), false);
  });
  it('payments: only the payer proposes, only the receiver or OWNER/ADMIN confirms', () => {
    assert.equal(can(member, 'settlement:propose', { fromMember: 'M' }), true);
    assert.equal(can(member, 'settlement:propose', { fromMember: 'X' }), false);
    assert.equal(can(member, 'settlement:resolve', { toMember: 'M' }), true);
    assert.equal(can(member, 'settlement:resolve', { toMember: 'X' }), false);
    assert.equal(can(admin, 'settlement:resolve', { toMember: 'X' }), true);
    assert.equal(can(viewer, 'settlement:resolve', { toMember: 'V' }), false);
  });
});
