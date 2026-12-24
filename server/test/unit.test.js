import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSummary, simplifyDebts } from '../src/lib/balances.js';
import { rs, toPaisa } from '../src/lib/money.js';
import { can } from '../src/lib/permissions.js';
import { computeShares, equalSplit } from '../src/lib/splits.js';

const roster = [{ id: 'a', name: 'Ali' }, { id: 'b', name: 'Bilal' }, { id: 'c', name: 'Cara' }];
const sum = shares => shares.reduce((s, x) => s + x.paisa, 0);

describe('money', () => {
  it('parses rupees to paisa without floating point error', () => {
    assert.equal(toPaisa('0.1', 'x') + toPaisa('0.2', 'x'), 30);
    assert.equal(toPaisa('7800', 'x'), 780000);
    assert.equal(toPaisa(12.5, 'x'), 1250);
  });
  it('rejects bad amounts', () => {
    for (const bad of ['', 'abc', '-5', '0', '1.234', '99999999999', null, {}]) assert.throws(() => toPaisa(bad, 'Amount'), /Amount/, String(bad));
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
    for (let t = 1; t < 500; t += 7) for (let n = 1; n <= 3; n++) {
      assert.equal(sum(equalSplit(t, roster.slice(0, n).map(m => m.id))), t);
    }
  });
});

describe('balances', () => {
  const trip = { budgetPaisa: 100000, members: roster };
  const e = (paidBy, amountPaisa, shares) => ({ id: paidBy + amountPaisa, paidBy, amountPaisa, shares, category: 'Food', date: '2026-10-24', description: 'x' });

  it('net balances always add up to zero', () => {
    const exp = [e('a', 30000, equalSplit(30000, ['a', 'b', 'c'])), e('b', 10001, equalSplit(10001, ['a', 'b']))];
    const s = buildSummary(trip, exp, []);
    assert.equal(s.members.reduce((t, m) => t + m.net, 0), 0);
    assert.equal(s.totalPaisa, 40001);
  });
  it('only CONFIRMED settlements change balances', () => {
    const exp = [e('a', 30000, equalSplit(30000, ['a', 'b', 'c']))];
    const pending = buildSummary(trip, exp, [{ status: 'pending', from: 'b', to: 'a', amountPaisa: 10000 }]);
    assert.equal(pending.members.find(m => m.id === 'b').net, -10000);
    assert.equal(pending.pendingSettlements, 1);
    const done = buildSummary(trip, exp, [{ status: 'confirmed', from: 'b', to: 'a', amountPaisa: 10000 }]);
    assert.equal(done.members.find(m => m.id === 'b').net, 0);
    assert.equal(done.members.find(m => m.id === 'a').net, 10000);
  });
  it('simplified debts settle everybody', () => {
    const debts = simplifyDebts({ a: 5000, b: -3000, c: -2000 });
    assert.deepEqual(debts, [{ from: 'b', to: 'a', amount: 3000 }, { from: 'c', to: 'a', amount: 2000 }]);
  });
  it('budget percentage', () => {
    assert.equal(buildSummary(trip, [e('a', 50000, equalSplit(50000, ['a']))], []).budgetUsedPercent, 50);
  });
});

describe('permission matrix', () => {
  const leader = { id: 'L', role: 'leader' };
  const member = { id: 'M', role: 'member' };
  const viewer = { id: 'V', role: 'viewer' };
  it('non-members can do nothing', () => assert.equal(can(null, 'trip:read'), false));
  it('everyone in the trip can read', () => [leader, member, viewer].forEach(m => assert.equal(can(m, 'trip:read'), true)));
  it('only leaders manage the trip', () => {
    for (const a of ['trip:update', 'trip:delete', 'members:manage', 'activity:clear']) {
      assert.equal(can(leader, a), true); assert.equal(can(member, a), false); assert.equal(can(viewer, a), false);
    }
  });
  it('viewers cannot create expenses', () => {
    assert.equal(can(viewer, 'expense:create'), false);
    assert.equal(can(member, 'expense:create'), true);
  });
  it('members modify only their own expenses; leaders any', () => {
    assert.equal(can(member, 'expense:modify', { createdBy: 'u1' }, 'u1'), true);
    assert.equal(can(member, 'expense:modify', { createdBy: 'u2' }, 'u1'), false);
    assert.equal(can(leader, 'expense:modify', { createdBy: 'u2' }, 'u1'), true);
    assert.equal(can(viewer, 'expense:modify', { createdBy: 'u1' }, 'u1'), false);
  });
  it('payments: only the payer proposes, only the receiver confirms', () => {
    assert.equal(can(member, 'settlement:propose', { fromMember: 'M' }), true);
    assert.equal(can(member, 'settlement:propose', { fromMember: 'X' }), false);
    assert.equal(can(member, 'settlement:resolve', { toMember: 'M' }), true);
    assert.equal(can(member, 'settlement:resolve', { toMember: 'X' }), false);
    assert.equal(can(leader, 'settlement:resolve', { toMember: 'X' }), true);
    assert.equal(can(viewer, 'settlement:resolve', { toMember: 'V' }), false);
  });
});
