import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rs } from './format.js';

test('rs() formats paisa with Indian grouping', () => {
  assert.equal(rs(2400000), 'Rs 24,000.00');
  assert.equal(rs(10000000), 'Rs 1,00,000.00');
  assert.equal(rs(-505), '-Rs 5.05');
  assert.equal(rs(0), 'Rs 0.00');
});
