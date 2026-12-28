import test from 'node:test';
import assert from 'node:assert/strict';
import { csvCell, expensesCsv, settleMessage } from '../src/lib/report.js';

const group = { title: 'Hunza', members: [{ id: 'a', name: 'Ali' }, { id: 'b', name: 'Sara' }] };

test('CSV cells are quoted and formula injection is neutralised', () => {
  assert.equal(csvCell('=SUM(A1)'), `"'=SUM(A1)"`);
  assert.equal(csvCell('+cmd|calc'), `"'+cmd|calc"`);
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
});

test('statement lists every member share', () => {
  const csv = expensesCsv(group, [
    {
      date: '2026-12-01',
      description: 'Fuel',
      category: 'Travel',
      paidBy: 'a',
      splitMode: 'equal',
      amountPaisa: 1000,
      note: 'Tank full',
      shares: [{ member: 'a', paisa: 500 }, { member: 'b', paisa: 500 }]
    }
  ]);
  assert.match(csv, /"Share: Sara"/);
  assert.match(csv, /"Ali","equal","10.00","Tank full","5.00","5.00"/);
});

test('settle message covers debts and the settled case', () => {
  assert.match(settleMessage(group, { totalPaisa: 1000, debts: [{ from: 'b', to: 'a', amount: 500 }] }), /Sara pays Ali Rs 5\.00/);
  assert.match(settleMessage(group, { totalPaisa: 0, debts: [] }), /All settled/);
});
