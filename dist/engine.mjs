import { calculateJurisdiction } from './jurisdictions.mjs';

export const periodsByFrequency = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
const rates = [.10, .12, .22, .24, .32, .35, .37];

// Publication 15-T, section 1, automated payroll percentage method.
// Each row preserves the IRS's published lower bounds and base tax at those bounds.
const years = {
  2026: {
    socialSecurityLimit: 184500,
    nonresident: {
      legacy: { weekly: 226.90, biweekly: 453.80, semimonthly: 491.70, monthly: 983.30 },
      modern: { weekly: 309.60, biweekly: 619.20, semimonthly: 670.80, monthly: 1341.70 },
    },
    single: {
      standard: [[7500,19900,57900,113200,209275,263725,648100], [0,1240,5800,17966,41024,58448,192979.25]],
      multiple: [[8050,14250,33250,60900,108938,136163,328350], [0,620,2900,8983,20512,29224,96489.63]],
    },
    married: {
      standard: [[19300,44100,120100,230700,422850,531750,788000], [0,2480,11600,35932,82048,116896,206583.50]],
      multiple: [[16100,28500,66500,121800,217875,272325,400450], [0,1240,5800,17966,41024,58448,103291.75]],
    },
    head: {
      standard: [[15550,33250,83000,121250,217300,271750,656150], [0,1770,7740,16155,39207,56631,191171]],
      multiple: [[12075,20925,45800,64925,112950,140175,332375], [0,885,3870,8077.50,19603.50,28315.50,95585.50]],
    },
  },
  2025: {
    socialSecurityLimit: 176100,
    nonresident: {
      legacy: { weekly: 205.80, biweekly: 411.50, semimonthly: 445.80, monthly: 891.70 },
      modern: { weekly: 288.50, biweekly: 576.90, semimonthly: 625, monthly: 1250 },
    },
    single: {
      standard: [[6400,18325,54875,109750,203700,256925,632750], [0,1192.50,5578.50,17651,40199,57231,188769.75]],
      multiple: [[7500,13463,31738,59175,106150,132763,320675], [0,596.25,2789.25,8825.50,20099.50,28615.50,94384.88]],
    },
    married: {
      standard: [[17100,40950,114050,223800,411700,518150,768700], [0,2385,11157,35302,80398,114462,202154.50]],
      multiple: [[15000,26925,63475,118350,212300,265525,390800], [0,1192.50,5578.50,17651,40199,57231,101077.25]],
    },
    head: {
      standard: [[13900,30900,78750,117250,211200,264400,640250], [0,1700,7442,15912,38460,55484,187031.50]],
      multiple: [[11250,19750,43675,62925,109900,136500,324425], [0,850,3721,7956,19230,27742,93515.75]],
    },
  },
};

const benefitPlans = {
  medical: ['Medical', 'health'], dental: ['Dental', 'health'], vision: ['Vision', 'health'],
  healthFsa: ['Health FSA', 'health'], dependentFsa: ['Dependent care FSA', 'health'], hsa: ['HSA', 'health'],
  traditional401k: ['Traditional 401(k)', 'retirement'], roth401k: ['Roth 401(k)', 'afterTax'],
  traditional403b: ['Traditional 403(b)', 'retirement'], roth403b: ['Roth 403(b)', 'afterTax'],
};
const earningsLabels = { salary: 'Salary', hourly: 'Hourly pay', overtime: 'Overtime', double: 'Double time' };

function number(value, label) {
  const n = value == null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(n) || n < 0) throw new RangeError(label + ' must be a nonnegative number.');
  return n;
}

function cents(amount) {
  const rounded = Math.round((amount + Math.abs(amount) * Number.EPSILON) * 100);
  if (!Number.isSafeInteger(rounded)) throw new RangeError('The amount is outside the supported range for a paycheck.');
  return rounded;
}

function money(amount) {
  return cents(amount) / 100;
}

function total(lines) {
  return lines.reduce((sum, line) => sum + cents(line.amount), 0) / 100;
}

function payrollDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Choose a valid pay date.');
  const date = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== value) throw new RangeError('Choose a valid pay date.');
  const year = date.getUTCFullYear();
  if (!Object.hasOwn(years, year)) throw new RangeError('Choose a pay date in 2025 or 2026 for the available federal rules.');
  return years[year];
}

function earningsFor(rows, periods) {
  return rows.map(row => {
    const rate = number(row.amount, 'Pay amount');
    if (!Object.hasOwn(earningsLabels, row.type)) throw new RangeError('Choose a supported earnings type.');
    let amount;
    if (row.type === 'salary') {
      if (row.method && !['annual', 'period'].includes(row.method)) throw new RangeError('Choose annual or per-paycheck salary.');
      amount = row.method === 'period' ? rate : rate / periods;
    } else {
      const multiplier = row.type === 'double' ? 2 : row.type === 'overtime' ? 1.5 : 1;
      amount = rate * number(row.hours, 'Hours') * multiplier;
    }
    return { label: earningsLabels[row.type], amount: money(amount) };
  });
}

function benefitLines(rows, gross) {
  let remaining = gross;
  let limited = false;
  const lines = rows.map(row => {
    const type = String(row.type);
    const catchup = type.endsWith('Catchup');
    const baseType = catchup ? type.slice(0,-7) : type;
    if (!Object.hasOwn(benefitPlans, baseType) || (catchup && !baseType.endsWith('401k') && !baseType.endsWith('403b'))) {
      throw new RangeError('Choose a supported benefit.');
    }
    const [name, category] = benefitPlans[baseType];
    let amount = number(row.amount, name + ' contribution');
    if (row.method === 'percent') {
      if (amount > 100) throw new RangeError('Benefit percentages must be 100% or less.');
      amount = gross * amount / 100;
    } else if (row.method && row.method !== 'dollars') {
      throw new RangeError('Choose a dollar amount or percentage for each benefit.');
    }
    const requested = money(amount);
    amount = Math.min(remaining, requested);
    limited ||= amount < requested;
    remaining = money(remaining - amount);
    return { label: catchup ? name + ' catch-up' : name, type, category, amount, includeInNet: row.includeInNet !== false };
  });
  return { lines, limited };
}

function regularWithholding(wages, federal, rules, periods, frequency) {
  const legacy = Boolean(federal.legacy);
  const multiple = !legacy && Boolean(federal.multipleJobs);
  let status = federal.status || 'single';
  if (legacy && status === 'marriedHigher') status = 'single';
  if ((!legacy && status === 'marriedHigher') || (legacy && status === 'head') || !['single','married','head'].includes(status)) {
    throw new RangeError('Choose a filing status for this version of Form W-4.');
  }
  if (federal.nonresident) status = 'single';
  const adjustment = federal.nonresident ? rules.nonresident[legacy ? 'legacy' : 'modern'][frequency] : 0;
  let annual = (wages + adjustment) * periods;
  if (legacy) {
    const allowances = number(federal.allowances, 'Allowances');
    if (!Number.isInteger(allowances)) throw new RangeError('Allowances must be a whole number.');
    annual -= 4300 * allowances;
  } else {
    annual += number(federal.otherIncome, 'Other income') - number(federal.deductions, 'Deductions');
    if (!multiple) annual -= status === 'married' ? 12900 : 8600;
  }
  const [lower, bases] = rules[status][multiple ? 'multiple' : 'standard'];
  const index = lower.findLastIndex(bound => bound <= annual);
  const tentative = index < 0 ? 0 : bases[index] + (annual - lower[index]) * rates[index];
  const credits = legacy ? 0 : number(federal.dependentCredit, 'Annual credits');
  return Math.max(0, tentative - credits) / periods + number(federal.extra, 'Extra withholding');
}

function employeeTaxes({ wages, fica, bonus, flat, federal, ytd, rules, periods, frequency }) {
  const supplementalYtd = number(ytd.supplemental, 'Prior supplemental wages');
  const mandatory = bonus ? Math.max(0, wages - Math.max(0, 1000000 - supplementalYtd)) : 0;
  const ordinary = wages - mandatory;
  let fit = mandatory * .37;
  if (!federal.exemptFit && ordinary > 0) {
    fit += flat ? ordinary * .22 : regularWithholding(ordinary, federal, rules, periods, frequency);
  }
  const ssRoom = Math.max(0, rules.socialSecurityLimit - number(ytd.ss, 'Prior Social Security wages'));
  const medicareRoom = Math.max(0, 200000 - number(ytd.medicare, 'Prior Medicare wages'));
  const taxes = [
    { label: 'Federal income tax', amount: money(fit) },
    { label: 'Social Security', amount: federal.exemptSS ? 0 : money(Math.min(ssRoom, fica) * .062) },
    { label: 'Medicare', amount: federal.exemptMedicare ? 0 : money(fica * .0145) },
  ];
  if (!federal.exemptMedicare && fica > medicareRoom) {
    taxes.push({ label: 'Additional Medicare', amount: money((fica - medicareRoom) * .009) });
  }
  return taxes;
}

function forward(input, earnings, rules, periods, frequency) {
  const gross = total(earnings);
  const { lines: benefits, limited } = benefitLines(input.benefits || [], gross);
  const fica = money(gross - total(benefits.filter(line => line.category === 'health')));
  const wages = money(fica - total(benefits.filter(line => line.category === 'retirement')));
  const bonus = (input.mode === 'gross' && input.payType === 'bonus') || (input.mode === 'grossUp' && input.grossUpType === 'bonus');
  const flat = bonus && input.flatBonus !== false;
  const federal = input.federal || {};
  const ytd = input.ytd || {};
  const puertoRico = input.workState === 'PR' && input.homeState === 'PR';
  const federalLines = employeeTaxes({ wages, fica, bonus, flat, federal, ytd, rules, periods, frequency });
  const taxes = puertoRico ? federalLines.filter(line => line.label !== 'Federal income tax') : federalLines;
  const region = calculateJurisdiction({
    workState: input.workState, homeState: input.homeState, payDate: input.payDate, periods, gross,
    incomeTaxWages: wages, ficaWages: fica, state: input.state || {}, priorWages: number(ytd.state, 'Prior state wages'),
    employeeFica: total(federalLines.slice(1)), priorSocialSecurityWages: ytd.ss, priorMedicareWages: ytd.medicare,
    exemptSS: federal.exemptSS, exemptMedicare: federal.exemptMedicare,
    supplemental: flat, bonus, nonresident: federal.nonresident, benefits, healthHsa: total(benefits.filter(line => line.type === 'hsa')),
  });
  taxes.push(...region.lines);
  const taxTotal = total(taxes);
  const benefitTotal = total(benefits);
  const notices = [];
  if (region.notice) notices.push(region.notice);
  if (puertoRico) notices.push('Federal income tax is excluded for a bona fide Puerto Rico resident earning Puerto Rico-source wages from a private employer. Social Security and Medicare still apply.');
  if (limited) notices.push('Benefit deductions were limited to available gross pay in the order entered.');
  if (benefits.some(line => line.amount > 0)) notices.push('Benefit entries assume eligible payroll contributions within applicable plan and annual limits.');
  if (input.payDate.startsWith('2026') && benefits.some(line => line.amount > 0 && line.type.startsWith('traditional') && line.type.endsWith('Catchup'))) {
    notices.push('A 2026 catch-up contribution generally must be Roth if your 2025 Social Security wages with the plan sponsor exceeded $150,000.');
  }
  if (!puertoRico && federal.nonresident && !flat) notices.push('The standard nonresident alien wage adjustment applies. Tax treaty and student exceptions require separate review.');
  if (!puertoRico && bonus && !flat) notices.push('The regular withholding method treats this bonus as the only wages in its pay period.');
  if (!puertoRico && flat) notices.push('The 22% optional flat rate assumes a separately identified bonus and federal income tax withheld from regular wages in this or the preceding calendar year. Supplemental wages over $1 million use 37%.');
  return {
    gross, net: money(gross - taxTotal - benefitTotal), earnings, taxes, taxTotal, benefits, benefitTotal,
    notices, region, partial: region.coverage !== 'complete',
  };
}

function grossUp(input, rules, periods, frequency) {
  if (input.targetMethod && !['annual','period'].includes(input.targetMethod)) throw new RangeError('Choose a per-paycheck or annual target.');
  const target = cents(number(input.target, 'Target pay') / (input.targetMethod === 'annual' ? periods : 1));
  const label = input.grossUpType === 'bonus' ? 'Gross bonus' : 'Gross salary';
  const evaluate = candidate => {
    const result = forward(input, [{ label, amount: candidate / 100 }], rules, periods, frequency);
    const excluded = total(result.benefits.filter(line => !line.includeInNet));
    return { result, value: cents(result.net + excluded) };
  };
  let low = 0;
  let high = Math.max(1, target);
  // Bound the search to values that still have sufficient precision for penny-level payroll calculations.
  const ceiling = 100_000_000_000_000;
  while (evaluate(high).value < target && high < ceiling) high = Math.min(high * 2, ceiling);
  if (evaluate(high).value < target) throw new RangeError('This target cannot be reached with these deductions and elections.');
  while (low < high) {
    const midpoint = low + Math.floor((high - low) / 2);
    if (evaluate(midpoint).value >= target) high = midpoint;
    else low = midpoint + 1;
  }
  // Separate rounded tax lines can momentarily reduce net pay as gross pay increases by one cent.
  let best = evaluate(low);
  for (let candidate = Math.max(0, low - 8); candidate <= low + 8; candidate++) {
    const trial = evaluate(candidate);
    if (Math.abs(trial.value - target) < Math.abs(best.value - target)) best = trial;
    if (trial.value === target) {
      best = trial;
      break;
    }
  }
  if (best.value !== target) best.result.notices.push('Rounding or a withholding threshold prevents an exact match to the requested target.');
  return best.result;
}

export function calculate(input) {
  const rules = payrollDate(input.payDate);
  const frequency = input.frequency || 'biweekly';
  if (!Object.hasOwn(periodsByFrequency, frequency)) throw new RangeError('Choose a supported pay frequency.');
  if ((input.workState === 'PR') !== (input.homeState === 'PR')) throw new RangeError('Cross-border Puerto Rico payroll requires separate federal and territorial rules and is currently unavailable.');
  const periods = periodsByFrequency[frequency];
  const result = input.mode === 'grossUp'
    ? grossUp(input, rules, periods, frequency)
    : forward(input, earningsFor(input.earnings || [], periods), rules, periods, frequency);
  if (result.net < 0) throw new RangeError('Taxes and benefit elections exceed the available paycheck. Reduce the deductions or extra withholding.');
  return result;
}
