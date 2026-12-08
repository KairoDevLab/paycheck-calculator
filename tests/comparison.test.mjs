import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../dist/engine.mjs';
import { changePerCheck, paycheckSnapshot } from '../dist/comparison.mjs';

test('a pinned check retains its amounts, period and coverage while a visitor edits the current check', () => {
  const input = {payDate:'2026-12-08', frequency:'biweekly', workState:'TX', homeState:'TX', federal:{status:'single'},
    earnings:[{type:'salary',method:'period',amount:3000}]};
  const snapshot = () => paycheckSnapshot(calculate(input),input);
  const pinned = snapshot();
  assert.equal(pinned.net,2450.12);
  input.earnings[0].amount = 3100;
  assert.equal(changePerCheck(pinned,snapshot()),70.35);
  assert.equal(pinned.gross,3000);
  input.frequency = 'monthly';
  assert.equal(changePerCheck(pinned,snapshot()),null);
  input.workState = input.homeState = 'AL';
  assert.equal(snapshot().partial,true);
  assert.equal(pinned.work,'TX');
  assert.equal(pinned.partial,false);
});
