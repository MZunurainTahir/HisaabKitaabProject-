import assert from 'node:assert/strict';
import { it } from 'node:test';
import { buildExpense } from '../src/lib/expenses.js';

const group = { members: [{ id: 'a' }] };
const body = { description: 'Hotel', amount: '10', currency: 'USD', paidBy: 'a', date: '2026-01-01', category: 'Stay', splitMode: 'equal', participants: ['a'] };

it('uses the stored rate and keeps it on edit', () => {
  const first = buildExpense(body, group, { USD: 290 });
  assert.equal(first.amountPaisa, 290000);
  assert.equal(buildExpense(body, group, { USD: 300 }, first).amountPaisa, 290000);
});
