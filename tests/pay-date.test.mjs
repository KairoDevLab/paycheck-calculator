import assert from 'node:assert/strict';
import test from 'node:test';
import { readPayDate } from '../dist/pay-date.mjs';

test('typed and calendar pay dates share the same supported ISO date', () => {
  assert.equal(readPayDate('1/1/2025'), '2025-01-01');
  assert.equal(readPayDate('12/31/2026'), '2026-12-31');
  assert.equal(readPayDate('2026-12-07'), '2026-12-07');
  for (const invalid of ['', '2025-02-29', '04/31/2026', '01/01/2027', '12/31/2024', '12/']) {
    assert.equal(readPayDate(invalid), '');
  }
});
