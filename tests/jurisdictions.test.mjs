import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateJurisdiction, jurisdictions, fieldsForState } from '../dist/jurisdictions.mjs';

const calc = (code, overrides = {}) => calculateJurisdiction({
  workState: code, payDate: '2026-03-13', periods: 26, gross: 3000, ...overrides,
});
const dollars = result => result.lines.map(line => line.amount);

test('every jurisdiction and year has an explicit result and a source', () => {
  assert.equal(new Set(jurisdictions.map(state => state.code)).size, 52);
  for (const { code } of jurisdictions) {
    for (const year of [2025, 2026]) {
      const result = calc(code, { year });
      assert.ok(['complete', 'partial', 'unavailable'].includes(result.coverage));
      assert.ok(Array.isArray(fieldsForState(code, year)));
      assert.ok(result.sources.every(({ url }) => url.startsWith('https://')));
      if (result.coverage !== 'complete') assert.ok(result.notice);
    }
  }
});

test('California Method B reproduces published annualized examples E and F in both years', () => {
  const state = { filing: 'married', allowances: 4 };
  for (const [year, expectedE, expectedF] of [[2025, 5.47, 9.83], [2026, 4.13, 7.17]]) {
    assert.equal(calc('CA', { gross: 2400, periods: 24, year, state }).lines[0].amount, expectedE);
    assert.equal(calc('CA', { gross: 4750, periods: 12, year, state }).lines[0].amount, expectedF);
  }
  assert.deepEqual(dollars(calc('CA')), [134.01, 39]);
});

test('HSA contributions add back for both California taxes and retirement deferrals reduce PIT alone', () => {
  assert.deepEqual(dollars(calc('CA', { ficaWages: 2900, incomeTaxWages: 2900, healthHsa: 100 })), [134.01, 39]);
  const result = dollars(calc('CA', { ficaWages: 3000, incomeTaxWages: 2900 }));
  assert.ok(result[0] < 134.01);
  assert.equal(result[1], 39);
  assert.deepEqual(dollars(calc('CA', { state: { exempt: true } })), [0, 39]);
  assert.deepEqual(dollars(calc('CA', { supplemental: true, bonus: true })), [306.90, 39]);
});

test('NYC residency, NY insurance, and IT-2104 elections affect independent lines', () => {
  assert.deepEqual(dollars(calc('NY', { state: { locality: 'nyc' } })), [140.30, 107.25, 12.96, 1.20]);
  assert.deepEqual(dollars(calc('NY', { state: { locality: 'none', additional: 20, noDisability: true, priorPfl: 410 } })), [160.30, 1.91, 0]);
  assert.equal(calc('NY').coverage, 'partial');
  assert.equal(calc('NY', { state: { locality: 'none' } }).coverage, 'complete');
  const top = calc('NY', { gross: 5007400, periods: 1, state: { locality: 'none' } });
  assert.equal(top.lines[0].amount, 555000);
  assert.equal(top.lines[1].amount, 411.91);
});

test('Yonkers residents and commuters use different methods and can overlap NYC residence', () => {
  assert.deepEqual(dollars(calc('NY', { state: { locality: 'yonkers' } })), [140.30, 23.50, 12.96, 1.20]);
  assert.deepEqual(dollars(calc('NY', { state: { locality: 'nycWorkYonkers' } })), [140.30, 107.25, 15, 12.96, 1.20]);
  // NYS-50-T-Y Method VIII, weekly $200 wages with a $2,000 annual exclusion.
  assert.equal(calc('NY', { gross: 200, periods: 52, state: { locality: 'workYonkers' } }).lines[1].amount, .81);
});

test('Arizona withholding uses the elected percentage of federal taxable pay', () => {
  assert.deepEqual(dollars(calc('AZ')), [60]);
  assert.deepEqual(dollars(calc('AZ', { incomeTaxWages: 2500, state: { rate: '3.5', additional: 10 } })), [97.5]);
  assert.deepEqual(dollars(calc('AZ', { state: { rate: '0' } })), [0]);
  assert.throws(() => calc('AZ', { state: { rate: 9 } }), /A-4/);
});

test('Alaska UI accounts for plan treatment, annual wage limit and payroll year', () => {
  assert.deepEqual(dollars(calc('AK', { priorWages: 54100 })), [.50]);
  assert.deepEqual(dollars(calc('AK', { year: 2025, priorWages: 54100 })), [0]);
  assert.deepEqual(dollars(calc('AK', { incomeTaxWages: 1000,
    benefits: [{ type: 'roth403bCatchup', amount: 200 }, { type: 'dependentFsa', amount: 100 }] })), [4.50]);
});

test('Washington Paid Leave has a wage cap and WA Cares continues above it', () => {
  assert.deepEqual(dollars(calc('WA', { priorWages: 184400, state: { tips: 500, industrialCoverage: 'entered', industrialAmount: 2.3 } })), [.81, 14.50, 2.30]);
  assert.equal(calc('WA').coverage, 'partial');
  assert.equal(calc('WA', { state: { industrialCoverage: 'none' } }).coverage, 'complete');
  assert.deepEqual(dollars(calc('WA', { year: 2025, priorWages: 176100 })), [0, 17.40]);
});

test('unsupported configurations do not silently use zero or a different year’s tables', () => {
  assert.equal(calc('OH', {year:2025}).coverage, 'unavailable');
  assert.equal(calc('OH').coverage, 'partial');
  assert.equal(calc('CA', { year: 2027 }).coverage, 'unavailable');
  assert.deepEqual(dollars(calc('OH', { state: { manualState: 112, manualLocal: 9 } })), [112, 9]);
  assert.equal(calc('OH', { state: { manualState: 112 } }).coverage, 'partial');
  assert.equal(calc('TX', { homeState: 'OK' }).coverage, 'unavailable');
  assert.equal(fieldsForState('TX', 2026, 'OK')[0].key, 'manualState');
  assert.equal(calc('TX').coverage, 'complete');
});

test('Illinois automated payroll method matches the state guide’s Alice example', () => {
  assert.deepEqual(dollars(calc('IL', { periods: 52, gross: 800, state: { allowances: 2, extraAllowances: 2 } })), [32.13]);
  assert.deepEqual(dollars(calc('IL', { supplemental: true, gross: 800, state: { allowances: 2 } })), [39.60]);
});

test('Iowa 2025 and 2026 agency examples use year-specific deductions and dollar allowances', () => {
  assert.deepEqual(dollars(calc('IA', { year: 2025, gross: 2100, state: { allowanceDollars: 40 } })), [60.72]);
  assert.deepEqual(dollars(calc('IA', { gross: 2100, state: { filing: 'head', allowanceDollars: 160 } })), [45.15]);
  assert.deepEqual(dollars(calc('IA', { gross: 5000, periods: 12, state: { filing: 'married', allowanceDollars: 80 } })), [101]);
  assert.deepEqual(dollars(calc('IA', { supplemental: true, gross: 5000 })), [190]);
});

test('Louisiana R-1306 examples 1 and 2 and elected per-check reduction', () => {
  assert.deepEqual(dollars(calc('LA', { gross: 700, periods: 52, state: { deduction: '1' } })), [13.98]);
  assert.deepEqual(dollars(calc('LA', { gross: 4600, state: { deduction: '2' } })), [111.54]);
  assert.deepEqual(dollars(calc('LA', { gross: 4600, state: { deduction: '2', reduction: 10 } })), [101.54]);
});

test('Philadelphia resident wage tax uses gross pay and changes on the pay-date boundary', () => {
  const input = { year: 2026, payDate: '2026-06-30', gross: 10000, ficaWages: 9500, incomeTaxWages: 8500, state: { locality: 'philadelphia' } };
  assert.deepEqual(dollars(calc('PA', input)), [291.65, 7, 374]);
  assert.deepEqual(dollars(calc('PA', { ...input, payDate: '2026-07-01' })), [291.65, 7, 373.5]);
  assert.equal(calc('PA').coverage, 'partial');
});

test('resident certificate and employer withholding election determine Iowa–Illinois reciprocity', () => {
  assert.equal(calc('IL', { homeState: 'IA' }).coverage, 'unavailable');
  const state = { reciprocity: true, withholdResident: true, allowanceDollars: 40 };
  assert.deepEqual(dollars(calc('IL', { homeState: 'IA', state })), dollars(calc('IA', { state })));
  assert.deepEqual(dollars(calc('IL', { homeState: 'IA', state: { ...state, withholdResident: false } })), []);
  assert.ok(fieldsForState('IA', 2026, 'IL').some(field => field.key === 'extraAllowances'));
});

test('California source wages for Nevada residents and wages between income-tax-free states', () => {
  assert.deepEqual(dollars(calc('CA', { homeState: 'NV' })), [134.01, 39]);
  assert.equal(calc('CA', { homeState: 'NV' }).coverage, 'complete');
  assert.equal(calc('TX', { homeState: 'FL' }).coverage, 'complete');
});

test('2026 NC-30 annualized method matches the official weekly example and handles elections', () => {
  const example = { gross: 450, periods: 52, state: { allowances: 2 } };
  assert.deepEqual(dollars(calc('NC', example)), [4]);
  assert.deepEqual(dollars(calc('NC', { ...example, state: { allowances: 2, additional: 10 } })), [14]);
  assert.deepEqual(dollars(calc('NC', { ...example, state: { allowances: 2, filing: 'head' } })), [0]);
  assert.deepEqual(dollars(calc('NC', { gross: 100, state: { additional: 5 } })), [5]);
  assert.deepEqual(dollars(calc('NC', { state: { exempt: true, additional: 5 } })), [0]);
  assert.equal(calc('NC', { incomeTaxWages: 2500 }).lines[0].amount, 82);
  assert.throws(() => calc('NC', { state: { allowances: 1.5 } }), /whole number/);
});

test('North Carolina keeps pay-stub inputs for prior entries and cases outside the regular 2026 method', () => {
  for (const extra of [{year: 2025}, {bonus: true}, {nonresident: true}, {homeState: 'VA'}]) {
    assert.equal(calc('NC', extra).coverage, 'unavailable');
    assert.deepEqual(dollars(calc('NC', {...extra, state:{manualState: 12}})), [12]);
  }
  const state = {manualState: 27, manualLocal: 3};
  assert.deepEqual(dollars(calc('NC', {state})), [27, 3]);
  assert.ok(fieldsForState('NC', 2026, 'NC', {state}).some(s => s.key === 'manualState'));
  assert.deepEqual(dollars(calc('NC', {state:{...state, ncMethod:'automatic'}})), [103]);
});

test('Indiana reproduces the WH-4 example in Notice #1 and skips exemptions on a bonus', () => {
  const state = {personal:5, dependents:3, firstTime:1, adopted:2, county:'Harrison'};
  assert.deepEqual(dollars(calc('IN', {state, gross:800, periods:52})), [13.96,4.73]);
  assert.deepEqual(dollars(calc('IN', {state, gross:800, periods:52, bonus:true})), [23.6,8]);
  assert.deepEqual(dollars(calc('IN', {state:{...state, additional:4, countyExtra:3}, gross:800, periods:52})), [17.96,7.73]);
  assert.equal(calc('IN').coverage, 'partial');
  const choices = fieldsForState('IN').find(field => field.key === 'county').options;
  assert.equal(choices.length, 94);
  assert.equal(new Set(choices.map(option => option.value)).size, 94);
  for (const {value} of choices.filter(option => option.value !== 'unknown')) {
    assert.equal(calc('IN', {state:{county:value}}).coverage, 'complete', value);
  }
  assert.throws(() => calc('IN', {state:{adopted:0.5}}), /whole number/);
});

test('Boone County uses the start of the pay period for its October rate change', () => {
  const boone = (payDate, boonePeriod) => calc('IN', {payDate, gross:1000, state:{county:'Boone',boonePeriod}});
  assert.deepEqual(dollars(boone('2026-09-30')), [29.5,17]);
  assert.equal(boone('2026-10-02').coverage, 'partial');
  assert.deepEqual(dollars(boone('2026-10-02','before')), [29.5,17]);
  assert.deepEqual(dollars(boone('2026-10-16','after')), [29.5,17.1]);
});

test('Kentucky and Michigan separate regular state withholding from local elections', () => {
  for (const [code,gross,state,expected] of [['KY',3270,{},104.65], ['MI',3000,{allowances:1},106.6]]) {
    const input = {gross, periods:12};
    assert.deepEqual(dollars(calc(code, {...input,state})), [expected]);
    assert.equal(calc(code, {...input,state}).coverage, 'partial');
    assert.equal(calc(code, {...input,state:{...state, localChoice:'entered'}}).coverage, 'partial');
    assert.equal(calc(code, {...input,state:{...state, localChoice:'none'}}).coverage, 'complete');
    assert.deepEqual(dollars(calc(code, {...input,state:{...state, localChoice:'entered', localAmount:12, additional:2}})), [expected+2,12]);
    assert.deepEqual(dollars(calc(code, {...input,state:{...state, localChoice:'entered', localAmount:12, exempt:true}})), [0,12]);
  }
  assert.deepEqual(dollars(calc('MI',{gross:1000, bonus:true,state:{allowances:3}})), [42.5]);
  assert.equal(calc('KY',{gross:1000, bonus:true}).coverage, 'unavailable');
});

test('new resident rules preserve manual amounts, prior years and cross-state fallback', () => {
  for (const code of ['MI','IN','KY']) {
    assert.deepEqual(dollars(calc(code, {state:{manualState:25,manualLocal:8,manualInsurance:1}})), [25,8,1]);
    assert.equal(calc(code,{year:2025}).coverage, 'unavailable');
    assert.equal(calc(code,{homeState:'WA'}).coverage, 'unavailable');
    assert.equal(calc(code,{nonresident:true}).coverage, 'unavailable');
  }
});
