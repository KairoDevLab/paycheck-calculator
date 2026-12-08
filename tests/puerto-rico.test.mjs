import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../dist/engine.mjs';
import { calculateJurisdiction, fieldsForState } from '../dist/jurisdictions.mjs';

const pr = (gross, state = {}, options = {}) => calculateJurisdiction({
  workState: 'PR', homeState: 'PR', year: 2026, periods: 12, gross, state, ...options,
});
const income = result => result.lines.find(line => line.label === 'Puerto Rico income tax')?.amount;

test('Form 499 R-4 regular withholding matches worked Hacienda examples', () => {
  // Employer guide pp. 6, 9 and 10. Each published payroll frequency has its own rounded table.
  for (const year of [2025, 2026]) {
    assert.equal(income(pr(1000, { personal: 'joint', dependents: 2, allowances: 2 }, { periods: 24, year })), 5.76);
    assert.equal(income(pr(4200, { personal: 'individual', allowances: 19 }, { year })), 238.43);
    assert.equal(income(pr(640, { personal: 'individual', dependents: 3 }, { periods: 52, year })), 17.93);
  }
  assert.ok(fieldsForState('PR', 2026).some(field => field.key === 'sinotRate'));
});

test('Puerto Rico limits and exemptions adjust the correct taxes independently', () => {
  const young = pr(2200, { personal: 'individual', youth: true, driverWeeks: 4 }, { priorWages: 8600 });
  assert.deepEqual(young.lines.map(line => line.amount), [0, 1.20, 2]);
  assert.equal(income(pr(4200, { personal: 'individual', allowances: 19, youth: true, priorYouth: 40000 })), 238.43);
  assert.ok(income(pr(4200, { personal: 'individual', sharedDependents: 1, veterans: 1 })) < income(pr(4200, { personal: 'individual' })));
  assert.throws(() => pr(1000, { sinotRate: .4 }), /0.30%/);
  assert.equal(pr(2200, { sinotRate: 0 }).lines[1].amount, 0);
});

test('local benefit exclusions are independent of US benefit classifications', () => {
  const options = { benefits: [{ type: 'hsa', amount: 100 }] };
  assert.equal(pr(4200, {}, options).coverage, 'partial');
  const checked = pr(4200, { checkedBenefits: true, incomeExcluded: 100, sinotExcluded: 50 }, options);
  assert.equal(checked.coverage, 'complete');
  assert.equal(income(checked), income(pr(4100)));
  assert.equal(checked.lines[1].amount, 12.45);
});

test('Puerto Rico bonus methods follow the employer guide’s separate payroll rules', () => {
  const irregular = priorBonusWages => ({ bonusMethod: 'irregular', priorBonusWages });
  const bonus = (gross, state, options = {}) => pr(gross, state, { bonus: true, ...options });
  assert.equal(income(bonus(10000, irregular(0))), 0);
  assert.equal(income(bonus(16000, irregular(10000))), 2240);
  assert.equal(income(bonus(20000, irregular(26000))), 3800);
  assert.equal(income(bonus(1500, { bonusMethod: 'previousRate', lastRate: '7' })), 105);
  assert.equal(income(bonus(90, { bonusMethod: 'aggregate', personal: 'individual', dependents: 3, coveredPay: 550, coveredTax: 11.63 }, { periods: 52 })), 6.30);
  assert.equal(income(bonus(600, { bonusMethod: 'christmas' })), 0);
  assert.equal(income(bonus(601, { bonusMethod: 'christmas' })), 42.07);
  assert.equal(income(bonus(2000, { bonusMethod: 'christmas', christmasRate: 12 })), 240);
  assert.equal(bonus(2000, { bonusMethod: 'christmas' }).coverage, 'partial');
  assert.equal(bonus(3000, {}).coverage, 'partial');
});

test('the PR bonus gross-up includes territorial tax, FICA, and disability premiums', () => {
  const result = calculate({
    payDate: '2026-12-02', frequency: 'weekly', workState: 'PR', homeState: 'PR',
    mode: 'grossUp', target: 1000, grossUpType: 'bonus', flatBonus: true,
    state: { bonusMethod: 'previousRate', lastRate: '14' },
  });
  assert.equal(result.net, 1000);
  assert.equal(result.partial, false);
  assert.equal(income(result.region), Number((result.gross * .14).toFixed(2)));
  assert.ok(result.taxes.every(line => line.label !== 'Federal income tax'));
});
