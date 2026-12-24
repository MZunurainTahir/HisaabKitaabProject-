import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Expense, Settlement, Trip, User } from '../src/repo/models.js';

/** Schema validation needs no database connection, so these always run. */
const oid = () => new mongoose.Types.ObjectId();
const m1 = oid();
const m2 = oid();
const goodExpense = () => ({
  tripId: oid(), description: 'Hotel', amountPaisa: 1000, originalPaisa: 1000, paidBy: m1, date: '2026-10-24', category: 'Stay',
  splitMode: 'equal', shares: [{ member: m1, paisa: 500 }, { member: m2, paisa: 500 }], createdBy: oid()
});

describe('Mongoose schemas', () => {
  it('accepts a valid expense', () => assert.equal(new Expense(goodExpense()).validateSync(), undefined));
  it('rejects shares that do not add up to the total', () => {
    const e = new Expense({ ...goodExpense(), shares: [{ member: m1, paisa: 400 }, { member: m2, paisa: 500 }] });
    assert.match(e.validateSync().message, /Shares must add up/);
  });
  it('rejects bad category, split mode, date, amount and fractional paisa', () => {
    for (const bad of [{ category: 'Hacking' }, { splitMode: 'random' }, { date: '24/10/2026' }, { amountPaisa: 0 }, { amountPaisa: 10.5 }, { description: 'ab' }, { currency: 'XYZ' }]) {
      assert.ok(new Expense({ ...goodExpense(), ...bad }).validateSync(), JSON.stringify(bad));
    }
  });
  it('trip needs a leader and a valid role', () => {
    assert.ok(new Trip({ title: 'Trip', createdBy: oid(), members: [{ name: 'Ann', role: 'member' }] }).validateSync());
    assert.ok(new Trip({ title: 'Trip', createdBy: oid(), members: [{ name: 'Ann', role: 'boss' }] }).validateSync());
    assert.equal(new Trip({ title: 'Trip', createdBy: oid(), members: [{ name: 'Ann', role: 'leader' }] }).validateSync(), undefined);
  });
  it('user needs a valid username and a password hash', () => {
    assert.ok(new User({ username: 'a b', displayName: 'Ann', passwordHash: 'x' }).validateSync());
    assert.ok(new User({ username: 'ann', displayName: 'Ann' }).validateSync());
    assert.equal(new User({ username: 'ann', displayName: 'Ann', passwordHash: 'x' }).validateSync(), undefined);
  });
  it('settlement status must be one of the allowed values', () => {
    const base = { tripId: oid(), from: m1, to: m2, amountPaisa: 100, createdBy: oid() };
    assert.equal(new Settlement(base).validateSync(), undefined);
    assert.ok(new Settlement({ ...base, status: 'maybe' }).validateSync());
  });
});
