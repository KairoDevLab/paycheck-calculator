import { register } from './pennsylvania-rates.mjs';

export function philadelphiaRate(date, resident) {
  const rates = date >= '2026-07-01' ? [.03735,.03425] : date >= '2025-07-01' ? [.0374,.0343] : [.0375,.0344];
  return rates[resident ? 0 : 1];
}

const philadelphia = '510012-515001';
const describe = ([name,county,district]) => name+' · '+district+' SD · '+county+' County';
const places = Object.entries(register).map(([id,row]) => [id,describe(row)]).sort((a,b) => a[1].localeCompare(b[1]));
export const paNames = [...new Set(Object.values(register).map(([name]) => name))];
const location = id => Object.hasOwn(register,id) ? register[id] : null;

export function paFields(model, {select,number}) {
  const state = model.state;
  const work = location(state.paWork);
  const fields = [select('paWork','Work municipality and district', [['','Choose your workplace'], ...places])];
  if (model.homeState === 'PA') {
    fields.push(select('paHome','Home municipality and district', [['','Choose your residence'], ['same','Same as work'], ...places]));
  }
  if (work?.[5]) {
    const annual = work[5];
    const modes = [['','Choose how payroll collects it']];
    if (!(model.mode === 'gross' && model.payType === 'bonus')) {
      modes.push(['regular','Prorate each regular paycheck']);
      if (annual <= 10) modes.push(['first','Collect in full this check']);
    }
    modes.push(['skip','Exempt, already paid or no deduction'],['entered','Enter actual deduction']);
    fields.push(select('paServices','Local services tax · $'+annual+' yearly',modes));
    if (state.paServices === 'entered') fields.push(number('servicesTax','Local services tax this check ($)'));
  }
  return fields;
}

export function paLocal(input, {add,cite,pending,amount}, result) {
  const {state,homeState,payDate,gross,ficaWages,periods,bonus} = input;
  if (!payDate.startsWith('2026')) return pending('Use the Pennsylvania register for the year of this check.');
  const work = location(state.paWork);
  const homeId = homeState === 'PA' ? (state.paHome === 'same' ? state.paWork : state.paHome) : null;
  const home = location(homeId);
  cite(['Pennsylvania · Earned income tax register','https://dced.pa.gov/local-government/local-income-tax-information/psd-codes-and-eit-rates/']);
  cite(['Pennsylvania · Withholding rules','https://dced.pa.gov/local-government/local-income-tax-information/local-withholding-tax-faqs/']);
  if (!work || (homeState === 'PA' && !home)) return pending('Choose the municipality and school district for work and home.');
  result.cityName = home && home !== work ? home[0]+' / '+work[0] : work[0];
  const month = Number(payDate.slice(5,7));
  if (homeId === philadelphia || state.paWork === philadelphia) {
    add('Philadelphia Wage Tax',gross * philadelphiaRate(payDate,homeId === philadelphia));
    cite(['Philadelphia Revenue · Wage Tax','https://www.phila.gov/services/business-self-employment/business-taxes/wage-tax-employers/']);
  } else {
    if (month < (home?.[6] ?? 1) || month < (work[7] ?? 1)) {
      return pending('A local rate changed after this pay date. Enter the earlier rates from payroll.');
    }
    const resident = home?.[3] ?? 0;
    const workplace = work[4];
    const rate = Math.max(resident,workplace);
    add((resident > workplace ? home[0] : work[0])+' EIT · '+rate+'%',ficaWages * rate / 100);
  }
  const annual = work[5];
  if (!annual) return result;
  cite(['Pennsylvania · Local services tax','https://dced.pa.gov/local-government/local-income-tax-information/local-services-tax/']);
  const mode = state.paServices;
  let fee;
  if (mode === 'entered') fee = amount(state.servicesTax,'local services tax');
  else if (mode === 'skip') fee = 0;
  else if (!bonus && month >= (work[8] ?? 1)) {
    if (mode === 'regular') fee = Math.floor(annual * 100 / periods) / 100;
    if (mode === 'first' && annual <= 10) fee = annual;
  }
  if (fee == null) return pending('Confirm local services tax for this check. Use the actual deduction for exemptions, catch-up or a separate bonus.');
  add(work[0]+' services tax',fee);
  return result;
}
