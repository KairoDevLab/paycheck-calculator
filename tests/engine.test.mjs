import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../dist/engine.mjs';

const base = {
  payDate: '2026-12-07', frequency: 'biweekly', workState: 'TX', homeState: 'TX',
  earnings: [{ type: 'salary', method: 'annual', amount: 78000 }],
};
const paycheck = (changes = {}) => calculate({ ...base, ...changes });
const tax = (result, label) => result.taxes.find(line => line.label === label)?.amount ?? 0;
const perCheck = amount => [{ type: 'salary', method: 'period', amount }];
const bonus = (target, changes = {}) => paycheck({ mode: 'grossUp', target, grossUpType: 'bonus', flatBonus: true, ...changes });
const medical = (amount, includeInNet) => ({ type: 'medical', amount, includeInNet });

test('2026 biweekly TX salary reconciles to the observed ADP paycheck', () => {
  const result = paycheck();
  assert.equal(result.gross, 3000);
  assert.equal(tax(result, 'Federal income tax'), 320.38);
  assert.equal(tax(result, 'Social Security'), 186);
  assert.equal(tax(result, 'Medicare'), 43.50);
  assert.equal(result.net, 2450.12);
  assert.equal(result.taxTotal, 549.88);
  assert.equal(result.partial, false);
});

test('annual and per-period salary targets reverse through the same tax engine', () => {
  for (const [target, targetMethod] of [[2450.12,'period'],[63703.12,'annual']]) {
    const result = paycheck({ mode: 'grossUp', grossUpType: 'salary', targetMethod, target });
    assert.equal(result.net, 2450.12);
    assert.equal(result.gross, 3000);
  }
});

test('flat bonus gross-up includes optional net-target benefit treatment', () => {
  assert.equal(bonus(1000).gross, 1421.46);
  const included = bonus(1000, { benefits: [medical(100, true)] });
  const excluded = bonus(1000, { benefits: [medical(100, false)] });
  assert.deepEqual([included.gross, included.net], [1521.46, 1000]);
  assert.deepEqual([excluded.gross, excluded.net], [1379.32, 900]);
});

test('employee Social Security and Additional Medicare thresholds apply inside a paycheck', () => {
  const result = paycheck({ ytd: { ss: 184000, medicare: 199500 } });
  assert.equal(tax(result, 'Social Security'), 31);
  assert.equal(tax(result, 'Medicare'), 43.50);
  assert.equal(tax(result, 'Additional Medicare'), 22.50);
  const prior = paycheck({ payDate: '2025-12-31', ytd: { ss: 175600 } });
  assert.equal(tax(prior, 'Social Security'), 31);
  assert.equal(tax(prior, 'Federal income tax'), 337.46);
});

test('the mandatory 37% rate applies only to supplemental wages beyond $1 million', () => {
  const result = bonus(1410, { ytd: { supplemental: 999000, ss: 184500, medicare: 205000 } });
  const expected = 220 + (result.gross - 1000) * .37;
  assert.equal(tax(result, 'Federal income tax'), Number(expected.toFixed(2)));
  assert.equal(result.net, 1410);
  const allMandatory = bonus(1000, { federal: { exemptFit: true }, ytd: { supplemental: 1000000 } });
  assert.equal(tax(allMandatory, 'Federal income tax'), Number((allMandatory.gross * .37).toFixed(2)));
});

test('health, traditional and Roth elections use different FIT and FICA wage bases', () => {
  const benefits = [medical(100), { type: 'traditional401k', method: 'percent', amount: 5 }, { type: 'roth403bCatchup', amount: 80 }];
  const result = paycheck({ benefits });
  assert.deepEqual(result.benefits.map(line => line.amount), [100,150,80]);
  assert.equal(tax(result, 'Federal income tax'), tax(paycheck({ earnings: perCheck(2750) }), 'Federal income tax'));
  assert.equal(tax(result, 'Social Security'), 179.80);
  assert.equal(tax(result, 'Medicare'), 42.05);
  assert.equal(result.net, Number((3000 - result.taxTotal - 330).toFixed(2)));
});

test('2026 modern W-4 steps and pre-2020 elections follow their own worksheets', () => {
  const modern = paycheck({ federal: { status: 'married', multipleJobs: true, dependentCredit: 3000, otherIncome: 5000, deductions: 2000, extra: 10 } });
  // Adjusted annual pay $81,000, in the $66,500 bracket. Step 3 credits are annual.
  assert.equal(tax(modern, 'Federal income tax'), Number((((5800 + 14500 * .22 - 3000) / 26) + 10).toFixed(2)));
  const legacy = paycheck({ federal: { legacy: true, status: 'marriedHigher', allowances: 2, extra: 25, dependentCredit: 8000 } });
  assert.equal(tax(legacy, 'Federal income tax'), 345.38);
  const head = paycheck({ federal: { status: 'head' } });
  assert.equal(tax(head, 'Federal income tax'), Number(((1770 + (69400 - 33250) * .12) / 26).toFixed(2)));
});

test('nonresident payroll period adjustments change FIT but preserve FICA', () => {
  const result = paycheck({ federal: { nonresident: true } });
  const reference = paycheck({ earnings: perCheck(3000 + 619.20) });
  assert.equal(tax(result, 'Federal income tax'), tax(reference, 'Federal income tax'));
  assert.equal(tax(result, 'Social Security'), 186);
});

test('additional federal tax, Social Security and Medicare exemptions are independent', () => {
  const result = paycheck({ federal: { exemptFit: true, extra: 10, exemptMedicare: true } });
  assert.equal(tax(result, 'Federal income tax'), 0);
  assert.equal(tax(result, 'Medicare'), 0);
  assert.equal(tax(result, 'Social Security'), 186);
  assert.equal(tax(paycheck({ federal: { exemptSS: true } }), 'Medicare'), 43.50);
});

test('mixed pay lines annualize salary and multiply overtime and double-time base rates', () => {
  const result = paycheck({ earnings: [
    ...base.earnings, { type: 'hourly', amount: '25', hours: 5 },
    { type: 'overtime', amount: 25, hours: 1.5 }, { type: 'double', amount: 25, hours: 2 },
  ] });
  assert.deepEqual(result.earnings.map(line => line.amount), [3000,125,56.25,100]);
  assert.equal(result.gross, 3281.25);
});

test('low pay and zero pay stay bounded', () => {
  assert.equal(paycheck({ earnings: [], benefits: [medical(200)] }).net, 0);
  const result = paycheck({ earnings: perCheck(100), benefits: [medical(150)] });
  assert.equal(result.net, 0);
  assert.equal(result.benefitTotal, 100);
  assert.ok(result.notices.some(text => text.includes('limited to available gross')));
  assert.throws(() => paycheck({ federal: { extra: 5000 } }), /exceed the available/);
  assert.throws(() => bonus(500, { benefits: [{ type: 'medical', method: 'percent', amount: 100 }] }), /cannot be reached/);
});

test('invalid dates, elections, amounts and cross-border Puerto Rico payroll are rejected', () => {
  for (const payDate of ['2024-11-01','2026-02-30','2026-2-12','n/a']) {
    assert.throws(() => paycheck({ payDate }), RangeError);
  }
  assert.throws(() => paycheck({ frequency: 'whatever' }), RangeError);
  assert.throws(() => paycheck({ earnings: perCheck(-100) }), RangeError);
  assert.throws(() => paycheck({ earnings: perCheck('x') }), RangeError);
  assert.throws(() => paycheck({ benefits: [{ type: 'unknown', amount: 200 }] }), RangeError);
  assert.throws(() => paycheck({ federal: { legacy: true, status: 'head' } }), RangeError);
  assert.throws(() => paycheck({ federal: { legacy: true, allowances: 0.5 } }), RangeError);
  assert.throws(() => paycheck({ workState: 'PR', homeState: 'VA' }), /Puerto Rico/);
});

test('Puerto Rico private-employer resident scenario keeps FICA and omits federal income tax', () => {
  const result = paycheck({ workState: 'PR', homeState: 'PR' });
  assert.ok(result.taxes.every(line => line.label !== 'Federal income tax'));
  assert.equal(tax(result, 'Social Security'), 186);
  assert.ok(result.notices.some(text => text.includes('bona fide Puerto Rico resident')));
});

test('a gross bonus is the starting wage for a net estimate', () => {
  const result = paycheck({ mode: 'gross', payType: 'bonus', flatBonus: true, earnings: perCheck(1000) });
  assert.equal(result.gross, 1000);
  assert.equal(tax(result, 'Federal income tax'), 220);
  assert.equal(result.net, 703.50);
});

test('a $230,000 annual salary paid twice a month starts each check at $9,583.33', () => {
  const state = { workState: 'WA', homeState: 'WA', frequency: 'semimonthly' };
  const annual = paycheck({ ...state, earnings: [{ type: 'salary', method: 'annual', amount: 230000 }] });
  const perPaycheck = paycheck({ ...state, earnings: perCheck(9583.33) });
  assert.equal(annual.gross, 9583.33);
  assert.equal(annual.net, perPaycheck.net);
  assert.equal(paycheck({ ...state, earnings: perCheck(230000) }).net, 129116.11);
});
