const sources = [
  { label: 'Hacienda · Employer withholding guide, Appendices 1–3', url: 'https://hacienda.pr.gov/sites/default/files/tablas_retencion_2017_2.pdf' },
  { label: 'Hacienda · Withholding tables in effect', url: 'https://hacienda.pr.gov/comerciantes/patronos-y-agentes-retenedores/tablas-de-retencion-withholding-tables' },
  { label: 'Puerto Rico Department of Labor · SINOT', url: 'https://www.trabajo.pr.gov/sinot.asp' },
  { label: 'Puerto Rico Department of Labor · Driver insurance', url: 'https://www.trabajo.pr.gov/seguro_choferil.asp' },
  { label: 'IRS · Employment taxes in Puerto Rico', url: 'https://www.irs.gov/taxtopics/tc903' },
];

// The per-period exemptions and offsets in the Hacienda manual are rounded independently.
const tables = {
  52: {
    individual: 67, joint: 135, veteran: 29, dependent: 48, allowance: 9.50,
    brackets: [[173.10,.07,12.10], [480.80,.14,45.80], [798.10,.25,133.60], [1182.70,.33,228.20]],
  },
  26: {
    individual: 135, joint: 270, veteran: 57.50, dependent: 96, allowance: 19,
    brackets: [[346.20,.07,24.20], [961.50,.14,91.50], [1596.20,.25,267.10], [2365.40,.33,456.30]],
  },
  24: {
    individual: 146, joint: 292, veteran: 62.50, dependent: 104, allowance: 21,
    brackets: [[375,.07,26.30], [1041.70,.14,99.20], [1729.20,.25,289.40], [2562.50,.33,494.40]],
  },
  12: {
    individual: 292, joint: 583, veteran: 125, dependent: 208, allowance: 41.50,
    brackets: [[750,.07,52.50], [2083.30,.14,198.30], [3458.30,.25,578.70], [5125,.33,988.70]],
  },
};

export function puertoRicoFields({ number, select, checkbox }, model) {
  const fields = [
    select('personal', 'Form 499 R-4 personal exemption', [
      ['none', 'No exemption claimed'], ['individual', 'Individual, or half of joint exemption'], ['joint', 'Full joint exemption'],
    ]),
    number('dependents', 'Full dependent exemptions', '1'), number('sharedDependents', 'Half dependent exemptions', '1'),
    number('allowances', 'Deduction allowances on Form 499 R-4', '1'),
    number('veterans', 'Eligible veteran exemptions claimed', '1'),
    checkbox('youth', 'Claim the eligible age 16–26 wage exemption'),
    number('driverWeeks', 'Weeks of covered driving work on this check', '1'),
    { ...number('sinotRate', 'Employee SINOT contribution rate (%)'), default: .30, max: .30 },
  ];
  if (!model || model.state?.youth) fields.push(number('priorYouth', 'Youth wage exemption already used this year ($)'));
  if (!model || model.benefits?.some(row => Number(row.amount) > 0)) fields.push(
    number('incomeExcluded', 'Benefit deductions excluded from PR income-tax wages ($)'),
    number('sinotExcluded', 'Benefit deductions excluded from SINOT wages ($)'),
    checkbox('checkedBenefits', 'I verified the Puerto Rico benefit exclusions above'),
  );
  if (model && !(model.mode === 'gross' && model.payType === 'bonus') && !(model.mode === 'grossUp' && model.grossUpType === 'bonus')) return fields;
  fields.push(select('bonusMethod', 'Puerto Rico bonus withholding method', [
      ['unspecified', 'Select for a bonus check'], ['aggregate', 'Combine bonus with regular wages for covered periods'],
      ['previousRate', 'Off-cycle bonus using last regular bracket'],
      ['irregular', 'Off-cycle bonus with no regular payroll this year'], ['christmas', 'Christmas bonus'],
      ['manual', 'Enter employer withholding'],
    ]));
  const method = model?.state?.bonusMethod;
  if (!model || method === 'previousRate') fields.push(select('lastRate', 'Tax bracket on the last regular Puerto Rico check', [
      ['unknown', 'Choose bracket'], ['7','7%'], ['14','14%'], ['25','25%'], ['33','33%'],
    ]));
  if (!model || method === 'irregular') fields.push(number('priorBonusWages', 'Prior PR wages this year for irregular bonus method ($)'));
  if (!model || method === 'aggregate') fields.push(
    { ...number('coveredPeriods', 'Regular periods covered by aggregate-method bonus', '1'), default: 1, min: 1 },
    number('coveredPay', 'Regular PR taxable wages for those periods ($)'),
    number('coveredTax', 'PR tax already withheld for those periods ($)'),
  );
  if (!model || method === 'christmas') fields.push({ ...number('christmasRate', 'Effective withholding rate on nearest paycheck for Christmas bonus over $1,500 (%)'), default: '' });
  if (!model || method === 'manual') fields.push(number('manualBonus', 'Employer withholding on this bonus ($)'));
  return fields;
}

function nonnegative(value, label) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n < 0) throw new RangeError('Enter a nonnegative number for ' + label + '.');
  return n;
}

function count(value, label) {
  const n = nonnegative(value, label);
  if (!Number.isSafeInteger(n)) throw new RangeError('Enter a whole number for ' + label + '.');
  return n;
}

function money(amount) {
  return Math.round((amount + Math.abs(amount) * Number.EPSILON) * 100) / 100;
}

function regularIncomeTax(wages, periods, state) {
  const schedule = tables[periods];
  if (!schedule) throw new RangeError('The Puerto Rico tables cover weekly, biweekly, semimonthly and monthly checks.');
  const key = state.personal || 'none';
  if (!['none','individual','joint'].includes(key)) throw new RangeError('Choose a Puerto Rico personal exemption.');
  const personal = key === 'none' ? 0 : schedule[key];
  const veterans = count(state.veterans, 'veteran exemptions');
  if (veterans > 2) throw new RangeError('At most two veteran exemptions can be claimed.');
  const dependents = count(state.dependents, 'dependents') + .5 * count(state.sharedDependents, 'shared dependents');
  const adjusted = wages - personal - veterans * schedule.veteran - dependents * schedule.dependent
    - count(state.allowances, 'deduction allowances') * schedule.allowance;
  const row = schedule.brackets.findLast(([threshold]) => adjusted > threshold);
  return row ? Math.max(0, money(adjusted * row[1] - row[2])) : 0;
}

function bonusIncomeTax(wages, gross, state, periods) {
  if (state.bonusMethod === 'manual') return nonnegative(state.manualBonus, 'employer bonus withholding');
  if (state.bonusMethod === 'aggregate') {
    const periodsCovered = count(state.coveredPeriods ?? 1, 'periods covered by the bonus');
    if (!periodsCovered || periodsCovered > periods) throw new RangeError('Choose a valid number of payroll periods covered by the bonus.');
    const average = (wages + nonnegative(state.coveredPay, 'regular wages')) / periodsCovered;
    return Math.max(0, money(regularIncomeTax(average, periods, state) * periodsCovered - nonnegative(state.coveredTax, 'prior withholding')));
  }
  if (state.bonusMethod === 'christmas') {
    if (gross <= 600) return 0;
    if (gross <= 1500) return money(wages * .07);
    if (state.christmasRate == null || state.christmasRate === '') return null;
    const rate = nonnegative(state.christmasRate, 'previous effective withholding rate');
    if (rate > 100) throw new RangeError('The effective withholding rate cannot exceed 100%.');
    return money(wages * rate / 100);
  }
  if (state.bonusMethod === 'previousRate') {
    const rate = Number(state.lastRate);
    if (![7,14,25,33].includes(rate)) return null;
    return money(wages * rate / 100);
  }
  if (state.bonusMethod === 'irregular') {
    const accumulated = gross + nonnegative(state.priorBonusWages, 'prior irregular wages');
    const brackets = [[20900,.07],[21500,.14],[36000,.19],[50000,.25],[66000,.33]];
    return money(wages * (brackets.findLast(([threshold]) => accumulated > threshold)?.[1] ?? 0));
  }
  return null;
}

export function calculatePuertoRico({ state = {}, periods, gross, priorWages, benefits = [], bonus = false, year }) {
  const notices = [];
  const lines = [];
  const benefitsPaid = money(benefits.reduce((sum, row) => sum + nonnegative(row.amount, 'benefit deduction'), 0));
  const exclusions = Math.min(benefitsPaid, nonnegative(state.incomeExcluded, 'income-tax benefit exclusions'));
  const sinotExclusions = Math.min(benefitsPaid, nonnegative(state.sinotExcluded, 'SINOT benefit exclusions'));
  if (benefitsPaid > 0) {
    if (!state.checkedBenefits) notices.push('Confirm your Puerto Rico plan exclusions to complete the estimate.');
    if (Number(state.incomeExcluded) > benefitsPaid || Number(state.sinotExcluded) > benefitsPaid) {
      notices.push('Puerto Rico benefit exclusions are limited to the deductions taken from this check.');
    }
  }
  let wages = Math.max(0, gross - exclusions);
  if (state.youth) {
    const room = Math.max(0, 40000 - nonnegative(state.priorYouth, 'youth exemption already used'));
    wages = Math.max(0, wages - room);
  }
  const incomeTax = bonus ? bonusIncomeTax(wages, gross, state, periods) : regularIncomeTax(wages, periods, state);
  if (incomeTax == null) notices.push('Choose the Puerto Rico bonus method and any required rate to include territorial income tax.');
  else lines.push({ label: 'Puerto Rico income tax', amount: incomeTax });
  const rate = nonnegative(state.sinotRate ?? .30, 'employee SINOT rate');
  if (rate > .30) throw new RangeError('The employee SINOT rate cannot exceed 0.30%.');
  const room = Math.max(0, 9000 - nonnegative(priorWages, 'prior SINOT wages'));
  lines.push({ label: 'Puerto Rico SINOT', amount: money(Math.min(room, Math.max(0, gross - sinotExclusions)) * rate / 100) });
  const weeks = count(state.driverWeeks, 'covered driving weeks');
  if (weeks && gross > 0) lines.push({ label: 'Puerto Rico driver insurance', amount: .50 * weeks });
  return {
    lines, coverage: notices.length ? 'partial' : 'complete', notice: notices.join(' '),
    sources: [...sources, { label: 'Hacienda · Form 499R-2/W-2PR, ' + year,
      url: year === 2026
        ? 'https://hacienda.pr.gov/sites/default/files/documentos/comprobante_de_retencion_2026_informativo.pdf'
        : 'https://hacienda.pr.gov/sites/default/files/documentos/comprobante_de_retencion_2025_rev._05.25_informativo.pdf' }],
  };
}
