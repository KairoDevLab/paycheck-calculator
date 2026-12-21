import assert from 'node:assert/strict';
import test from 'node:test';
import { calculate } from '../dist/engine.mjs';
import { fieldsForState, jurisdictions } from '../dist/jurisdictions.mjs';
import { districts, municipalities } from '../dist/ohio-rates.mjs';
import { cityNames } from '../dist/city-taxes.mjs';
import { register } from '../dist/pennsylvania-rates.mjs';

function estimate(code, gross, state = {}, options = {}) {
  return calculate({workState:code, homeState:code, payDate:'2026-09-11', frequency:'biweekly',
    earnings:[{type:'salary',method:'period',amount:gross}], state, ...options});
}
const amounts = result => result.region.lines.map(line => line.amount);

test('Pennsylvania distinguishes districts within a municipality and compares work and home rates', () => {
  const state = {city:'paRegister',paWork:'022612-027451',paHome:'same',paServices:'regular'};
  const check = (fields={},options={}) => amounts(estimate('PA',2000,{...state,...fields},options)).slice(2);
  assert.deepEqual(check(),[60,2]);
  assert.deepEqual(check({paHome:'022612-021102'}),[30,2]);
  assert.deepEqual(check({paHome:'351022-357402'},{frequency:'monthly'}),[68,4.33]);
  assert.deepEqual(check({paHome:'510012-515001'}),[74.7,2]);
  assert.deepEqual(check({paWork:'510012-515001',paHome:'022612-027451'},{payDate:'2026-06-30'}),[68.6]);
  assert.deepEqual(check({paWork:'510012-515001',paHome:'022612-027451'}),[68.5]);
  assert.deepEqual(check({paWork:'010063-018523',paServices:'first'}),[32,10]);
  assert.deepEqual(check({paServices:'entered',servicesTax:7}),[60,7]);
  const commuter = estimate('PA',2000,state,{homeState:'NJ'});
  assert.deepEqual(amounts(commuter),[20,2]);
  assert.equal(commuter.partial,true);
  assert.equal(estimate('PA',2000,{...state,paServices:''}).partial,true);
  assert.equal(estimate('PA',2000,{...state,paHome:'missing'}).partial,true);
  assert.equal(estimate('PA',2000,{...state,paWork:'230303-238402'},{payDate:'2026-06-30'}).partial,true);
  assert.deepEqual(check({paWork:'230303-238402'},{payDate:'2026-07-01'}),[20]);
});

test('every 2026 Pennsylvania register row can be selected and calculated', () => {
  assert.equal(Object.keys(register).length,2627);
  assert.equal(new Set(Object.values(register).map(row=>row[1])).size,67);
  const fields = fieldsForState('PA',2026,'PA',{workState:'PA',homeState:'PA',state:{city:'paRegister'}});
  for (const key of ['paWork','paHome']) {
    const options = fields.find(field=>field.key === key).options;
    assert.equal(options.filter(item=>Object.hasOwn(register,item.value)).length,2627);
  }
  for (const [paWork,[,,,resident,work,fee]] of Object.entries(register)) {
    const result = estimate('PA',1000,{city:'paRegister',paWork,paHome:'same',paServices:'regular'});
    assert.equal(result.partial,false,paWork);
    assert.equal(amounts(result)[2],Math.round(Math.max(resident,work)*1000)/100,paWork);
    assert.equal(amounts(result)[3] ?? 0,Math.floor(fee*100/26)/100,paWork);
  }
});

test('Missouri follows the MO W-4 example and uses city wages for residents and commuters', () => {
  assert.deepEqual(amounts(estimate('MO',2916.67,{}, {frequency:'monthly'})), [59]);
  const city = {city:'Kansas City',cityRole:'resident'};
  const resident = estimate('MO',3000,city);
  assert.equal(resident.partial,false);
  assert.equal(amounts(resident).at(-1),30);
  const commuter = estimate('MO',3000,{...city,cityRole:'work',cityShare:50});
  assert.equal(commuter.net - resident.net,15);
  assert.deepEqual(amounts(estimate('MO',3000,{city:'St. Louis',cityRole:'resident',moElection:'fixed',fixedTax:30},
    {benefits:[{type:'traditional401k',method:'dollars',amount:100}]})),[30,29]);
  assert.equal(estimate('MO',3000,{city:'St. Louis'}).partial,true);
  assert.equal(estimate('MO',3000,{city:'none'}).partial,false);
  assert.throws(()=>estimate('MO',3000,{...city,cityRole:'work',cityShare:101}),/percentage/);
});

test('Wisconsin W-166 alternate method reproduces all three published checks', () => {
  assert.deepEqual(amounts(estimate('WI',350,{allowances:1},{frequency:'weekly'})),[7.59]);
  assert.deepEqual(amounts(estimate('WI',500,{allowances:3},{frequency:'weekly'})),[14.34]);
  assert.deepEqual(amounts(estimate('WI',1000,{allowances:3,filing:'married'})),[22.08]);
});

test('Circular M accounts for exemption thresholds, actual FICA, the annual limit and the surtax', () => {
  assert.deepEqual(amounts(estimate('MA',2000,{allowances:1})),[83.9,9.2]);
  assert.deepEqual(amounts(estimate('MA',2000,{allowances:1},{ytd:{ss:30000,medicare:30000,state:184000}})),[91.55,2.3]);
  assert.deepEqual(amounts(estimate('MA',2000,{allowances:1,priorMethod:'entered',priorFica:1990,head:true,blind:1})),[82.2,9.2]);
  assert.deepEqual(amounts(estimate('MA',307,{allowances:1,pfml:'none'})),[0,0]);
  assert.deepEqual(amounts(estimate('MA',100000,{priorMethod:'entered',priorFica:2000,pfml:'none'},{frequency:'monthly'})),[5307.5,0]);
});

test('Ohio uses dated schedules, city qualifying wages and the district-specific exemption rule', () => {
  const state={city:'18000',school:'0203',allowances:1};
  assert.deepEqual(amounts(estimate('OH',2025,state)),[45.87,50.63,10]);
  assert.deepEqual(amounts(estimate('OH',2025,{...state,school:'0502'},{payDate:'2026-07-31'})),[47.63,50.63,20.25]);
  assert.equal(estimate('OH',2025,{city:'18000'}).partial,true);
  assert.equal(estimate('OH',2025,{city:'noMunicipal',school:'none'}).partial,false);
  assert.throws(()=>estimate('OH',2025,{city:'86492'},{payDate:'2026-06-30'}),/municipality/);
  assert.equal(Object.keys(municipalities).length,681);
  assert.equal(Object.keys(districts).length,214);
  for (const city of Object.keys(municipalities)) {
    const result = estimate('OH',10000,{city,school:'none'});
    assert.equal(result.partial,false);
    assert.ok(Number.isFinite(result.net));
  }
  for (const school of Object.keys(districts)) assert.ok(amounts(estimate('OH',1000,{city:'noMunicipal',school}))[1]>0);
});

test('Detroit guide, two Michigan taxing cities and other city exemptions', () => {
  const resident={city:'Detroit',cityRole:'resident'};
  assert.equal(amounts(estimate('MI',200,{...resident,cityExemptions:3},{frequency:'weekly'}))[1],3.97);
  assert.deepEqual(amounts(estimate('MI',2000,{...resident,otherCity:'Grand Rapids'})).slice(1),[15,33]);
  assert.equal(amounts(estimate('MI',2000,{city:'Detroit',cityRole:'work',cityShare:60}))[1],14.4);
  assert.equal(cityNames('MI').length,24);
  for (const city of cityNames('MI')) assert.ok(amounts(estimate('MI',1000,{city,cityRole:'resident'}))[1]>0);
});

test('Maryland annualized withholding separates Baltimore City and county deductions', () => {
  assert.deepEqual(amounts(estimate('MD',2053.85,{mdCounty:'Baltimore City'})),[91.35,61.54]);
  assert.equal(amounts(estimate('MD',2053.85,{mdCounty:'Talbot'}))[1],46.15);
  assert.equal(estimate('MD',2000).partial,true);
});

test('a city selection replaces the local pay-stub field and keeps partial state coverage', () => {
  const state={city:'custom',cityName:'Example district',cityFixed:4,cityRate:1.25,manualState:75,manualLocal:12};
  assert.deepEqual(amounts(estimate('AL',2000,state)),[75,29]);
  assert.equal(estimate('AL',2000,state).partial,true);
  assert.equal(estimate('WI',2000,{city:'custom'}).partial,true);
  for (const {code} of jurisdictions) {
    const schema = fieldsForState(code,2026,code,{state:{},workState:code,homeState:code});
    assert.ok(schema.some(item => item.local && item.type === 'select'),code);
  }
  for (const code of ['MA','WI','MO','OH','MD']) {
    assert.deepEqual(amounts(estimate(code,2000,{manualState:25,manualLocal:5})),[25,5]);
    assert.equal(estimate(code,2000,{},{payDate:'2025-01-01'}).partial,true);
  }
});

test('Portland area annual withholding distinguishes Metro and county payroll districts', () => {
  const city='Portland Metro / Multnomah County';
  const local = (portlandArea,localAnnual) => estimate('OR',18000,{city,portlandArea,localAnnual});
  assert.deepEqual(amounts(local('both',200000)),[0,0]);
  assert.deepEqual(amounts(local('both',226000)),[10,15]);
  assert.deepEqual(amounts(local('metro',460000)),[100]);
  assert.deepEqual(amounts(local('county',460000)),[184.62]);
  assert.equal(local('both',226000).partial,true);
  assert.match(local('both',226000).region.notice,/Local deductions are shown separately/);
  assert.equal(amounts(local('',226000)).length,0);
});

test('Lexington-Fayette limits the school tax to residents and Wheeling uses paid weeks', () => {
  const city='Lexington-Fayette';
  assert.deepEqual(amounts(estimate('KY',2000,{city,cityRole:'resident'})).slice(1),[45,10]);
  assert.deepEqual(amounts(estimate('KY',2000,{city,cityRole:'work',cityShare:50})).slice(1),[22.5]);
  assert.deepEqual(amounts(estimate('WV',2000,{city:'Wheeling',weeks:2})),[4]);
});

test('survey-only Alabama rates require confirmation and Kentucky cities preserve other local deductions', () => {
  assert.equal(cityNames('AL').length,25);
  assert.deepEqual(amounts(estimate('AL',2000,{city:'Opelika'})),[20]);
  assert.deepEqual(amounts(estimate('AL',2000,{city:'Goodwater'})),[]);
  assert.deepEqual(amounts(estimate('AL',2000,{city:'Goodwater',confirmedRate:true,cityShare:50})),[7.5]);
  assert.equal(estimate('KY',2000,{city:'Bowling Green'}).partial,true);
  assert.deepEqual(amounts(estimate('KY',2000,{city:'Owensboro',districtAmount:5,districtChecked:true})).slice(1),[35.6,5]);
  assert.deepEqual(amounts(estimate('KY',10000,{city:'Covington',districtChecked:true})).slice(1),[173.86]);
  assert.deepEqual(amounts(estimate('KY',10000,{city:'Florence',districtChecked:true})).slice(1),[141.92]);
});

test('flat fees, local payroll taxes and existing city elections use one ledger line each', () => {
  assert.deepEqual(amounts(estimate('CO',500,{city:'Denver'})),[5.75]);
  assert.deepEqual(amounts(estimate('CO',500,{city:'Denver',feePaid:true})),[0]);
  assert.deepEqual(amounts(estimate('WV',2000,{city:'Huntington'})),[10]);
  assert.deepEqual(amounts(estimate('WV',2000,{city:'Weirton',oldWeeks:1},{payDate:'2026-05-27'})),[7]);
  assert.deepEqual(amounts(estimate('DE',2000,{city:'Wilmington',cityRole:'resident'})),[25]);
  assert.equal(amounts(estimate('KY',2000,{city:'Louisville Metro',cityRole:'work'}))[1],29);
  assert.deepEqual(amounts(estimate('OR',1244,{city:'Eugene'})),[0]);
  assert.deepEqual(amounts(estimate('OR',1245,{city:'Eugene'})),[5.48]);
  assert.equal(amounts(estimate('PA',2000,{city:'locality:phillyWork'}))[2],68.5);
  assert.deepEqual(amounts(estimate('PA',2000,{city:'paEit',cityName:'Municipality',homeRate:1.5,workRate:1,servicesTax:2,ratesChecked:true})).slice(2),[30,2]);
  assert.equal(amounts(estimate('NY',3000,{city:'locality:nyc'}))[1],107.25);
});
