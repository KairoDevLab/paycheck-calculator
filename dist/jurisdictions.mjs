import { countyRates } from './indiana-counties.mjs';
import { philadelphiaRate } from './pennsylvania-local.mjs';
import { addCityTaxes, cityFields, cityOptions, localSources } from './city-taxes.mjs';
import { withholdingGuides } from './state-withholding-links.mjs';
import { calculatePuertoRico, puertoRicoFields } from './puerto-rico.mjs';

export const jurisdictions = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'],
  ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'],
  ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'],
  ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'],
  ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'],
  ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'],
  ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'],
  ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'],
  ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['PR', 'Puerto Rico'],
  ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'],
  ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
].map(([code, name]) => ({ code, name }));

const noWageTax = new Set(['AK', 'FL', 'NV', 'NH', 'SD', 'TN', 'TX', 'WA', 'WY']);
const simpleNoTax = new Set(['FL', 'NV', 'NH', 'SD', 'TN', 'TX', 'WY']);

function crossStateRule(work, home) {
  if (!home || home === work) return 'same';
  if (simpleNoTax.has(home) && simpleNoTax.has(work)) return 'no-tax';
  if (work === 'CA' && simpleNoTax.has(home)) return 'california-work';
  if ((work === 'IA' && home === 'IL') || (work === 'IL' && home === 'IA')) return 'reciprocal';
  return 'manual';
}

const source = (label, url) => ({ label, url });
const noTaxSource = source('IRS · States without wage income tax', 'https://www.irs.gov/newsroom/many-taxpayers-may-be-able-to-file-their-state-tax-return-using-irs-free-file');
const stateDirectory = source('State and local tax agencies', 'https://www.usa.gov/state-taxes');
const caRates = source('California EDD · Contribution rates', 'https://edd.ca.gov/en/payroll_taxes/rates_and_withholding/');
const caBenefits = source('California EDD · Employee benefits', 'https://edd.ca.gov/siteassets/files/pdf_pub_ctr/de231eb.pdf');
const caSupplement = source('California EDD · Supplemental wages', 'https://edd.ca.gov/siteassets/files/pdf_pub_ctr/de231ps.pdf');
const nyState = source('New York · State withholding, 2026', 'https://www.tax.ny.gov/pdf/publications/withholding/nys50_t_nys.pdf');
const nyCity = source('New York · NYC withholding, 2026', 'https://www.tax.ny.gov/pdf/publications/withholding/nys50_t_nyc.pdf');
const nyYonkers = source('New York · Yonkers withholding, 2026', 'https://www.tax.ny.gov/pdf/publications/withholding/nys50_t_y.pdf');
const nyPfl = source('New York · Paid Family Leave, 2026', 'https://www.wcb.ny.gov/content/main/forms/PFLDocs/pfl-pay-deduction-notice-2026.pdf');
const nyDisability = source('New York · Disability contributions', 'https://apps.wcb.ny.gov/content/main/DisabilityBenefits/employee-disability-benefits.jsp');
const ncGuide = source('North Carolina DOR · 2026 NC-30 withholding guide', 'https://www.ncdor.gov/income-tax-withholding-tables-and-instructions-employers/open');
const azElection = source('Arizona DOR · Form A-4', 'https://azdor.gov/forms/withholding-forms/arizona-withholding-percentage-election');
const akRates = source('Alaska Labor · UI wage bases and rates', 'https://labor.alaska.gov/estax/faq/WagesDeductions.htm');
const akBenefits = source('Alaska Labor · Employment security tax handbook', 'https://labor.alaska.gov/estax/documents/taxbook.pdf');

const money = value => Math.round((Math.max(0, value) + Number.EPSILON) * 100) / 100;
const line = (label, rawAmount) => ({ label, amount: money(rawAmount) });
const amount = (value, label) => {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed) || parsed < 0) throw new RangeError(`Enter a nonnegative number for ${label}.`);
  return parsed;
};
const count = (value, label) => {
  const n = amount(value, label);
  if (!Number.isSafeInteger(n)) throw new RangeError(`Enter a whole number for ${label}.`);
  return n;
};
const number = (key, label, step = '0.01') => ({ key, label, type: 'number', default: 0, min: 0, step });
const checkbox = (key, label, defaultValue = false) => ({ key, label, type: 'checkbox', default: defaultValue });
const select = (key, label, choices, defaultValue = choices[0][0]) => ({
  key, label, type: 'select', default: defaultValue, options: choices.map(([value, label]) => ({ value, label })),
});
const extra = number('additional', 'Additional state withholding per check ($)');
const manual = [
  number('manualState', 'State withholding from your pay stub ($)'),
  number('manualLocal', 'Local withholding from your pay stub ($)'),
  number('manualInsurance', 'State insurance contributions from your pay stub ($)'),
];

const residentGuides = {
  MD: [source('Maryland · 2026 employer withholding guide', withholdingGuides.MD),
    source('Maryland · County and Baltimore City rates', 'https://www.marylandcomptroller.gov/content/dam/mdcomp/tax/legal-publications/facts/withholding-tax-facts-2026.pdf')],
  OH: [
    source('Ohio · Employer withholding tables', withholdingGuides.OH),
    source(...localSources.OH),
  ],
  MA: [
    source('Massachusetts DOR · 2026 Circular M, page 12', 'https://www.mass.gov/doc/massachusetts-circular-m-income-tax-withholding-tables-at-50-effective-january-1-2026/download#page=12'),
    source('Massachusetts · Paid leave contributions', 'https://www.mass.gov/info-details/paid-family-and-medical-leave-employer-contribution-rates-and-calculator'),
    source('Massachusetts · Paid leave wages', 'https://www.mass.gov/info-details/wage-contributions-reporting-for-paid-family-and-medical-leave'),
  ],
  WI: [source('Wisconsin DOR · W-166, pages 26–27', withholdingGuides.WI+'#page=26')],
  MO: [
    source('Missouri DOR · 2026 withholding formula', 'https://dor.mo.gov/forms/Withholding%20Formula_2026.pdf'),
    source('Missouri DOR · MO W-4', 'https://dor.mo.gov/forms/MO%20W-4.pdf'),
  ],
  IN: [source('Indiana DOR · Departmental Notice #1', 'https://www.in.gov/dor/files/reference/dn01.pdf')],
  KY: [source('Kentucky DOR · 2026 withholding formula', 'https://revenue.ky.gov/Forms/2026%20Withholding%20Formula.pdf'),
    source('Kentucky Secretary of State · Local occupational tax districts', 'https://web.sos.ky.gov/occupationaltax/')],
  MI: [source('Michigan Treasury · 2026 withholding guide', 'https://www.michigan.gov/taxes/-/media/Project/Websites/taxes/Forms/SUW/TY2026/446_Withholding-Guide_2026.pdf'),
    source('Michigan · City tax information', 'https://www.michigan.gov/mdcs/agency-serv/selfservice/links/city-tax-withholding-w4-forms')],
};

function payStubMethod(state) {
  return state.withholdingMethod ?? (manual.some(field => Number(state[field.key]) > 0) ? 'manual' : 'automatic');
}

function usePayStub(code, bonus, nonresident) {
  return nonresident || (bonus && ['KY', 'MA', 'WI', 'OH'].includes(code));
}

function residentFields(code, model) {
  const state = model?.state ?? {};
  const bonus = (model?.mode === 'gross' && model.payType === 'bonus') || (model?.mode === 'grossUp' && model.grossUpType === 'bonus');
  if (usePayStub(code, bonus, model?.federal?.nonresident)) return manual;
  const method = select('withholdingMethod', 'State withholding method', [
    ['automatic', 'Calculate from payroll elections'], ['manual', 'Enter deductions from a pay stub'],
  ], payStubMethod(state));
  if (payStubMethod(state) === 'manual') return [method, ...manual];
  const exempt = checkbox('exempt', 'Exempt from state income tax withholding');
  if (code === 'MD') return [method, select('mdCounty','County of residence or Baltimore City', [
    ['unknown','Choose your residence'], ...Object.keys(marylandRates).map(name => [name,name]),
  ]), select('filing','Maryland filing status', [['single','Single or married separately'],['joint','Joint, head of household or surviving spouse']]),
    number('allowances','MW507 exemptions','1'),extra,checkbox('exempt','Exempt from Maryland and local withholding')];
  if (code === 'OH') return [method, number('allowances', 'Ohio IT 4 exemptions', '1'), extra, exempt];
  if (code === 'WI') return [method, select('filing', 'WT-4 withholding status', [
    ['single', 'Single or married at single rate'], ['married', 'Married'],
  ]), number('allowances', 'WT-4 exemptions', '1'), extra, exempt];
  if (code === 'MA') {
    const fields = [method, number('allowances', 'M-4 total exemptions', '1'),
      select('blind', 'M-4 blindness exemptions', [['0', 'None'], ['1', 'One'], ['2', 'Two']]), extra,
      checkbox('head', 'Filing as head of household'), exempt,
      select('priorMethod', 'Prior FICA deduction this year', [['estimate', 'Use prior wages'], ['entered', 'Enter deduction already used']]),
      select('pfml', 'Employee paid leave contribution', [['standard', 'Full employee share (0.46%)'], ['none', 'Covered by employer or exempt'], ['entered', 'Enter my deduction']])];
    if (state.priorMethod === 'entered') fields.push(number('priorFica', 'Prior deduction used toward $2,000 cap ($)'));
    if (state.pfml === 'entered') fields.push(number('pfmlAmount', 'Paid leave per paycheck ($)'));
    return fields;
  }
  if (code === 'MO') {
    const fields = [method];
    if (!bonus) fields.push(select('filing', 'MO W-4 filing status', [
      ['single', 'Single, separate or spouse works'], ['married', 'Married, spouse does not work'], ['head', 'Head of household'],
    ]));
    fields.push(select('moElection', 'MO W-4 withholding', [
      ['standard', 'Standard or additional'], ['fixed', 'Line 3 reduced amount'], ['exempt', 'Exempt'],
    ]));
    if (state.moElection === 'fixed') fields.push(number('fixedTax', 'Line 3 amount per check ($)'));
    else if (state.moElection !== 'exempt') fields.push(extra);
    return fields;
  }
  if (code === 'IN') {
    const fields = [method];
    if (!bonus) fields.push(number('personal', 'WH-4 line 5 personal exemptions', '1'),
      number('dependents', 'WH-4 line 6 dependent exemptions', '1'), number('firstTime', 'WH-4 line 7 first-time dependent exemptions', '1'),
      number('adopted', 'WH-4 line 8 adopted-child exemptions', '1'));
    fields.push(extra, select('county', 'Indiana county on January 1', [
      ['unknown', 'Choose your January 1 county'], ...Object.keys(countyRates).map(name => [name, name]),
      ['none', 'Neither lived nor principally worked in Indiana on January 1'],
    ]));
    if (state.county === 'Boone' && model?.payDate >= '2026-10-01') fields.push(select('boonePeriod', 'When did this pay period begin?', [
      ['unknown', 'Choose period start'], ['before', 'Before October 1'], ['after', 'October 1 or later'],
    ]));
    fields.push(number('countyExtra', 'Additional county withholding per check ($)'));
    return fields;
  }
  const fields = [method];
  if (code === 'MI' && !bonus) fields.push(number('allowances', 'MI-W4 personal exemptions', '1'));
  fields.push(extra, checkbox('exempt', 'Exempt from state income tax withholding'),
    select('localChoice', code === 'KY' ? 'Local occupational taxes' : 'City income taxes', [
      ['unknown', 'Check which local taxes apply'], ['none', 'No local tax withheld'], ['entered', 'Enter total local withholding'],
    ]));
  if (state.localChoice === 'entered') fields.push(number('localAmount', 'Total local withholding per paycheck ($)'));
  return fields;
}

function ncMethod(state) {
  return state.ncMethod ?? (manual.some(field => Number(state[field.key]) > 0) ? 'manual' : 'automatic');
}

export function fieldsForState(code, year = 2026, homeState = code, model) {
  const state = model?.state ?? {};
  const elections = localElections(state);
  const schema = payrollFields(code, year, homeState, {...model,state:elections});
  const date = model?.payDate ?? year+'-01-01';
  const choices = cityOptions(code, date);
  const manualEntry = schema.some(item => item.key === 'manualState');
  const native = schema.find(item => ['locality','localChoice'].includes(item.key));
  const locals = [];
  const stateFields = [];
  for (const item of schema) {
    if (item === native) continue;
    if (['cityAdditional','cityAllowances','yonkersAdditional','localAmount','manualLocal'].includes(item.key)) {
      if (item.key === 'manualLocal' && (elections.locality === 'other' || (manualEntry && !state.city))) locals.push(item);
      if (item.key === 'localAmount' && elections.localChoice === 'entered') locals.push(item);
      if (item.key.startsWith('city') && ['nyc','nycWorkYonkers'].includes(elections.locality)) locals.push(item);
      if (item.key === 'yonkersAdditional' && ['yonkers','workYonkers','nycWorkYonkers'].includes(elections.locality)) locals.push(item);
    } else stateFields.push(item);
  }
  if (code === 'MD' && !manualEntry) return stateFields.map(item => item.key === 'mdCounty' ? {...item,local:true} : item);
  const options = [['', manualEntry ? 'Use pay-stub withholding' : 'Choose city or local tax']];
  if (code === 'PA') options.push(...choices);
  options.push(['none','No local tax withheld']);
  if (native) {
    for (const {value,label} of native.options) {
      if (!['unknown','none','entered'].includes(value)) options.push([native.key+':'+value,label]);
    }
  }
  if (code === 'OH' && Number(year) === 2026) options.push(['noMunicipal','No work city tax · check school district']);
  if (code === 'PA' && !manualEntry) options.push(['paEit','Enter both PA rates manually']);
  options.push(['custom','Enter a city rate or amount']);
  if (code !== 'PA') options.push(...choices);
  const picker = select('city', code === 'OH' ? 'Work municipality' : 'City or local tax', options);
  return [...stateFields, ...[picker,...locals,...cityFields(code, model ?? {state}, {select, number, checkbox})]
    .map(item => ({...item, local:true}))];
}

function payrollFields(code, year, homeState, model) {
  year = Number(year);
  const crossState = crossStateRule(code, homeState);
  if (![2025, 2026].includes(year) || crossState === 'manual') return manual;
  if (crossState === 'reciprocal') return [
    checkbox('reciprocity', 'My nonresidence certificate is on file'),
    checkbox('withholdResident', 'Employer withholds my resident state tax', true),
    ...payrollFields(homeState, year, homeState, model),
  ];
  if (year === 2026 && Object.hasOwn(residentGuides, code)) return residentFields(code, model);
  if (code === 'PR') return puertoRicoFields({ number, select, checkbox }, model);
  if (code === 'CA') return [
    select('filing', 'California DE 4 filing status', [['single', 'Single, dual income or multiple employers'], ['married', 'Married, one income'], ['head', 'Head of household']]),
    number('allowances', 'Regular withholding allowances', '1'),
    number('estimatedAllowances', 'Estimated deduction allowances', '1'),
    extra, checkbox('exempt', 'Exempt from California income tax withholding'),
    checkbox('exemptSdi', 'Exempt from California State Disability Insurance'),
  ];
  if (code === 'NY' && year === 2026) return [
    select('filing', 'New York IT-2104 filing status', [['single', 'Single or higher single rate'], ['married', 'Married']]),
    number('allowances', 'New York State and Yonkers allowances', '1'), extra,
    select('locality', 'Residence and work locality', [['unknown', 'Select locality'], ['none', 'Live outside NYC and Yonkers, work outside Yonkers'], ['nyc', 'Live in New York City'], ['yonkers', 'Live in Yonkers'], ['workYonkers', 'Live elsewhere in NY, work in Yonkers'], ['nycWorkYonkers', 'Live in NYC, work in Yonkers']]),
    number('cityAllowances', 'New York City allowances', '1'), number('cityAdditional', 'Extra NYC withholding per check ($)'),
    number('yonkersAdditional', 'Extra Yonkers withholding per check ($)'),
    number('priorPfl', 'Paid Family Leave already withheld this year ($)'),
    number('periodDisability', 'Disability already withheld this pay period ($)'),
    checkbox('noPfl', 'Employer pays Paid Family Leave or I have a waiver'),
    checkbox('noDisability', 'Employer covers my disability contribution'),
    checkbox('exempt', 'Exempt from NY income tax withholding'),
  ];
  if (code === 'AZ') return [
    select('rate', 'Arizona Form A-4 election', ['0', '0.5', '1', '1.5', '2', '2.5', '3', '3.5'].map(x => [x, x === '0' ? '0% (exempt)' : x + '%']), '2'), extra,
  ];
  if (code === 'NC' && year === 2026) {
    const state = model?.state ?? {};
    const isBonus = (model?.mode === 'gross' && model.payType === 'bonus') || (model?.mode === 'grossUp' && model.grossUpType === 'bonus');
    if (isBonus || model?.federal?.nonresident) return manual;
    const method = select('ncMethod', 'North Carolina withholding method', [
      ['automatic', 'Estimate using NC-4 or NC-4 EZ'], ['manual', 'Enter pay-stub amounts (including NC-4 NRA)'],
    ], ncMethod(state));
    if (ncMethod(state) === 'manual') return [method, ...manual];
    return [method, select('filing', 'NC-4 filing status', [
      ['single', 'Single, married or surviving spouse'], ['head', 'Head of household'],
    ]), number('allowances', 'NC-4 allowances', '1'), extra, checkbox('exempt', 'Exempt from North Carolina withholding')];
  }
  if (code === 'IL') return [
    number('allowances', 'IL-W-4 line 1 allowances', '1'),
    number('extraAllowances', 'IL-W-4 line 2 allowances', '1'), extra,
  ];
  if (code === 'IA') return [
    select('filing', 'Iowa W-4 status', [['other', 'Single, two incomes, or other'], ['head', 'Head of household'], ['married', 'Married, one income, or qualifying surviving spouse']]),
    number('allowanceDollars', 'Annual withholding allowances in dollars (pre-2024 forms: count × $40)'),
    extra, checkbox('exempt', 'Exempt from Iowa withholding'),
  ];
  if (code === 'LA') return [
    select('deduction', 'L-4 standard deduction', [['0', '0 · No deduction'], ['1', '1 · Single or married filing separately'], ['2', '2 · Joint, head of household or qualifying surviving spouse']]),
    extra, number('reduction', 'L-4 decrease in withholding per check ($)'),
    checkbox('exempt', 'Exempt from Louisiana withholding'),
  ];
  if (code === 'PA') return [
    select('locality', 'Pennsylvania local withholding', [
      ['unknown', 'Select a locality'], ['philadelphia', 'Live and work in Philadelphia'],
      ['phillyWork', 'Work in Philadelphia, live outside'],
      ['other', 'Enter combined local withholding'],
    ]),
    number('manualLocal', 'Other local income and services tax per check ($)'),
    extra, checkbox('exempt', 'Exempt from Pennsylvania income tax withholding'),
  ];
  if (code === 'AK') return [checkbox('exemptUi', 'Exempt from employee unemployment insurance')];
  if (code === 'WA') return [
    number('tips', 'Tips included in gross pay ($)'),
    checkbox('noPaidLeave', 'Employer covers my Paid Leave premium or I am exempt'),
    checkbox('noCares', 'Exempt from WA Cares or employer covers my premium'),
    select('industrialCoverage', 'Workers’ compensation deduction', [['unknown', 'Check my pay stub'], ['entered', 'Enter my deduction'], ['none', 'No employee deduction']]),
    number('industrialAmount', 'Workers’ compensation deduction per check ($)'),
  ];
  if (noWageTax.has(code) && code !== 'WA') return [];
  return manual;
}

// Agency annual tax schedules store the lower wage limit, marginal rate and cumulative tax at that limit.
const california = {
  2025: {
    low: [18368, 36736], standard: [5540, 11080], credit: 163.90, sdi: 0.012,
    single: [
      [0, 0.011, 0.00],
      [10756, 0.022, 118.32],
      [25499, 0.044, 442.67],
      [40245, 0.066, 1091.49],
      [55866, 0.088, 2122.48],
      [70606, 0.1023, 3419.60],
      [360659, 0.1133, 33092.02],
      [432787, 0.1243, 41264.12],
      [721314, 0.1353, 77128.03],
      [1000000, 0.1463, 114834.25],
    ],
    married: [
      [0, 0.011, 0.00],
      [21512, 0.022, 236.63],
      [50998, 0.044, 885.32],
      [80490, 0.066, 2182.97],
      [111732, 0.088, 4244.94],
      [141212, 0.1023, 6839.18],
      [721318, 0.1133, 66184.02],
      [865574, 0.1243, 82528.22],
      [1000000, 0.1353, 99237.37],
      [1442628, 0.1463, 159124.94],
    ],
    head: [
      [0, 0.011, 0.00],
      [21527, 0.022, 236.80],
      [51000, 0.044, 885.21],
      [65744, 0.066, 1533.95],
      [81364, 0.088, 2564.87],
      [96107, 0.1023, 3862.25],
      [490493, 0.1133, 44207.94],
      [588593, 0.1243, 55322.67],
      [980987, 0.1353, 104097.24],
      [1000000, 0.1463, 106669.70],
    ],
  },
  2026: {
    low: [18896, 37791], standard: [5706, 11412], credit: 168.30, sdi: 0.013,
    single: [
      [0, 0.011, 0.00],
      [11079, 0.022, 121.87],
      [26264, 0.044, 455.94],
      [41452, 0.066, 1124.21],
      [57542, 0.088, 2186.15],
      [72724, 0.1023, 3522.17],
      [371479, 0.1133, 34084.81],
      [445771, 0.1243, 42502.09],
      [742953, 0.1353, 79441.81],
      [1000000, 0.1463, 114220.27],
    ],
    married: [
      [0, 0.011, 0.00],
      [22158, 0.022, 243.74],
      [52528, 0.044, 911.88],
      [82904, 0.066, 2248.42],
      [115084, 0.088, 4372.30],
      [145448, 0.1023, 7044.33],
      [742958, 0.1133, 68169.60],
      [891542, 0.1243, 85004.17],
      [1000000, 0.1353, 98485.50],
      [1485906, 0.1463, 164228.58],
    ],
    head: [
      [0, 0.011, 0.00],
      [22173, 0.022, 243.90],
      [52530, 0.044, 911.75],
      [67716, 0.066, 1579.93],
      [83805, 0.088, 2641.80],
      [98990, 0.1023, 3978.08],
      [505208, 0.1133, 45534.18],
      [606251, 0.1243, 56982.35],
      [1000000, 0.1353, 105925.35],
      [1010417, 0.1463, 107334.77],
    ],
  },
};

const nySingle = [
  [0, .039, 0], [8500, .044, 332], [11700, .0515, 472], [13900, .054, 586],
  [80650, .059, 4190], [96800, .0703, 5143], [107650, .0753, 5906],
  [157650, .064, 9673], [215400, .1144, 13369], [265400, .0735, 19091],
];
const nyMarried = [
  [0, .039, 0], [8500, .044, 332], [11700, .0515, 472], [13900, .054, 586],
  [80650, .059, 4190], [96800, .0657, 5143], [107650, .0707, 5855],
  [157650, .0801, 9388], [211550, .064, 13708], [323200, .1349, 20854],
  [373200, .0735, 27600], [1077550, .0765, 79369],
];
const nycTable = [
  [0, .0205, 0], [8000, .028, 164], [8700, .0325, 184],
  [15000, .0395, 388], [25000, .0415, 783], [60000, .0425, 2236],
];

function bracketTax(schedule, taxable) {
  if (taxable <= 0) return 0;
  const [lower, rate, base] = schedule.findLast(([start]) => taxable >= start);
  return base + (taxable - lower) * rate;
}

function calculateCA({ year, state, periods, incomeTaxWages, ficaWages, healthHsa, supplemental, bonus }) {
  const schedule = california[year];
  const allowances = count(state.allowances, 'DE 4 allowances');
  const estimated = count(state.estimatedAllowances, 'DE 4 estimated deductions');
  const filing = state.filing ?? 'single';
  if (!['single', 'married', 'head'].includes(filing)) throw new RangeError('Choose a California filing status.');
  const largerDeduction = Number(filing === 'head' || (filing === 'married' && allowances >= 2));
  const pay = incomeTaxWages + healthHsa;
  const annualPay = pay * periods;
  let withholding = 0;
  if (supplemental) {
    withholding = pay * (bonus ? .1023 : .066);
  } else if (annualPay > schedule.low[largerDeduction]) {
    const taxable = annualPay - estimated * 1000 - schedule.standard[largerDeduction];
    withholding = Math.max(0, bracketTax(schedule[filing], taxable) - allowances * schedule.credit) / periods;
  }
  return {
    lines: [
      line('California income tax', state.exempt ? 0 : withholding + amount(state.additional, 'additional California tax')),
      line('California SDI', state.exemptSdi ? 0 : (ficaWages + healthHsa) * schedule.sdi),
    ], coverage: 'complete', notice: '',
    sources: [source(`California EDD · Method B, ${year}`, `https://edd.ca.gov/siteassets/files/pdf_pub_ctr/${year % 100}methb.pdf`), caRates, caBenefits, ...(supplemental ? [caSupplement] : [])],
  };
}

function annualNYTax(wages, married) {
  if (wages < (married ? 2155350 : 1077550)) return bracketTax(married ? nyMarried : nySingle, wages);
  if (wages < 5000000) return wages * .1045;
  if (wages < 25000000) return wages * .111;
  return wages * .117;
}

function yonkersNonresident(annualWages) {
  if (annualWages < 4000) return 0;
  if (annualWages <= 10000) return (annualWages - 3000) * .005;
  if (annualWages <= 20000) return (annualWages - 2000) * .005;
  if (annualWages <= 30000) return (annualWages - 1000) * .005;
  return annualWages * .005;
}

function calculateNY({ state, gross, incomeTaxWages, periods, supplemental }) {
  const married = state.filing === 'married';
  const annualWages = incomeTaxWages * periods;
  const nyTaxable = annualWages - (married ? 7950 : 7400) - count(state.allowances, 'New York allowances') * 1000;
  const withholding = supplemental ? incomeTaxWages * .117 : annualNYTax(nyTaxable, married) / periods;
  const lines = [line('New York income tax', state.exempt ? 0 : withholding + amount(state.additional, 'additional New York tax'))];
  const locality = state.locality ?? 'unknown';
  const sources = [nyState, nyPfl, nyDisability];
  if (['nyc', 'nycWorkYonkers'].includes(locality)) {
    const cityTaxable = annualWages - (married ? 5500 : 5000) - count(state.cityAllowances, 'NYC allowances') * 1000;
    const nyc = supplemental ? incomeTaxWages * .0425 : bracketTax(nycTable, cityTaxable) / periods;
    lines.push(line('New York City resident tax', state.exempt ? 0 : nyc + amount(state.cityAdditional, 'additional NYC tax')));
    sources.push(nyCity);
  }
  if (['yonkers', 'workYonkers', 'nycWorkYonkers'].includes(locality)) {
    const resident = locality === 'yonkers';
    let city = withholding * .1675;
    if (!resident) city = supplemental ? gross * .005 : yonkersNonresident(gross * periods) / periods;
    lines.push(line(resident ? 'Yonkers resident tax' : 'Yonkers nonresident tax', state.exempt ? 0 : city + amount(state.yonkersAdditional, 'extra Yonkers tax')));
    sources.push(nyYonkers);
  }
  const remainingPfl = Math.max(0, 411.91 - amount(state.priorPfl, 'prior NY Paid Family Leave premiums'));
  lines.push(line('New York Paid Family Leave', state.noPfl ? 0 : Math.min(remainingPfl, gross * .00432)));
  const remainingDisability = Math.max(0, 31.20 / periods - amount(state.periodDisability, 'disability withheld this period'));
  lines.push(line('New York disability insurance', state.noDisability ? 0 : Math.min(remainingDisability, gross * .005)));
  const known = ['none', 'nyc', 'nycWorkYonkers', 'yonkers', 'workYonkers'].includes(locality);
  return { lines, sources, coverage: known ? 'complete' : 'partial', notice: known ? '' : 'Choose your New York locality to include any NYC or Yonkers withholding.' };
}

function manualWithholding(state, notice) {
  const lines = [
    line('State tax (entered)', amount(state.manualState, 'state tax')),
    line('Local tax (entered)', amount(state.manualLocal, 'local tax')),
    line('State insurance (entered)', amount(state.manualInsurance, 'state insurance')),
  ].filter(item => item.amount > 0);
  return { lines, sources: [stateDirectory], coverage: lines.length ? 'partial' : 'unavailable', notice };
}

function incomeTaxOnly(label, tax, sources) {
  return { lines: [line(label, tax)], coverage: 'complete', notice: '', sources };
}

function calculateIndiana(input, wages, periods, state) {
  const sources = residentGuides.IN;
  const deduction = (key, annual) => money(count(state[key], 'WH-4 exemptions') * annual / periods);
  const deductions = input.bonus ? 0 : deduction('personal', 1000) + deduction('dependents', 1500)
    + deduction('firstTime', 1500) + deduction('adopted', 3000);
  const taxable = Math.max(0, wages - deductions);
  const lines = [line('Indiana income tax', taxable * .0295 + amount(state.additional, 'extra state withholding'))];
  let rate = Object.hasOwn(countyRates, state.county) ? countyRates[state.county] : undefined;
  if (state.county === 'Boone') {
    if (input.payDate < '2026-10-01' || state.boonePeriod === 'before') rate = .017;
    else if (state.boonePeriod !== 'after') rate = undefined;
  }
  if (state.county === 'none') rate = 0;
  if (rate === undefined) return { lines, sources, coverage: 'partial', notice: state.county === 'Boone'
    ? 'Choose when the pay period began to include Boone County withholding.'
    : 'Choose your January 1 county of residence to include county withholding. If you lived out of state then, use your principal Indiana work county on that date.' };
  lines.push(line('Indiana county income tax', taxable * rate + amount(state.countyExtra, 'extra county withholding')));
  return { lines, sources, coverage: 'complete', notice: '' };
}

const marylandRates = {
  Allegany:.032, 'Anne Arundel':null, 'Baltimore City':.032, 'Baltimore County':.032,
  Calvert:.032, Caroline:.032, Carroll:.0303, Cecil:.0274, Charles:.0303, Dorchester:.033,
  Frederick:null, Garrett:.0265, Harford:.0306, Howard:.032, Kent:.033, Montgomery:.032,
  'Prince George’s':.032, 'Queen Anne’s':.032, Somerset:.032, 'St. Mary’s':.032,
  Talbot:.024, Washington:.0295, Wicomico:.032, Worcester:.0225,
};

function calculateMaryland(wages, periods, state, bonus) {
  const joint = state.filing === 'joint';
  const annual = Math.max(0, wages * periods - 3400 - 3200 * count(state.allowances,'MW507 exemptions'));
  const limits = joint ? [150000,175000,225000,300000,600000,1200000] : [100000,125000,150000,250000,500000,1000000];
  let stateTax = annual * .0475;
  for (const [index,limit] of limits.entries()) {
    stateTax += Math.max(0, annual - limit) * (index === 4 ? .005 : .0025);
  }
  const skip = state.exempt || (!bonus && wages * periods < 5000);
  const withholding = bonus ? wages * .065 : stateTax / periods;
  const result = incomeTaxOnly('Maryland income tax', skip ? 0 :
    withholding + amount(state.additional,'extra Maryland withholding'), residentGuides.MD);
  const county = state.mdCounty;
  if (!Object.hasOwn(marylandRates, county)) {
    return {...result, coverage:'partial', notice:'Choose your Maryland county of residence or Baltimore City to include local withholding.'};
  }
  let local = marylandRates[county] * annual;
  if (county === 'Anne Arundel') {
    local = annual * .027 + Math.max(0,annual - (joint ? 75000 : 50000)) * .0024
      + Math.max(0,annual - (joint ? 480000 : 400000)) * .0026;
  }
  if (county === 'Frederick') {
    const rate = annual <= 25000 ? .0225 : annual <= (joint ? 100000 : 50000) ? .0275 :
      annual <= (joint ? 250000 : 150000) ? .0296 : .032;
    local = annual * rate;
  }
  const localTax = bonus ? wages * (marylandRates[county] ?? .032) : local / periods;
  result.lines.push(line(county+' local tax', skip ? 0 : localTax));
  result.cityName = county;
  result.notice = 'Annualized estimate using the actual local rate. Payroll tables may group rates or round by pay period.';
  return result;
}

function calculateWisconsin(wages, periods, state) {
  const annual = wages * periods;
  const married = state.filing === 'married';
  const deduction = married
    ? Math.max(0, 9461 - .20 * Math.max(0, annual - 25727))
    : Math.max(0, 6702 - .12 * Math.max(0, annual - 17780));
  const taxable = annual - deduction - count(state.allowances, 'WT-4 exemptions') * 400;
  const tax = bracketTax([
    [0, .0354, 0], [12760, .0465, 451.70], [25520, .053, 1045.04], [280950, .0765, 14582.83],
  ], taxable);
  return incomeTaxOnly('Wisconsin income tax', state.exempt ? 0 :
    tax / periods + amount(state.additional, 'additional Wisconsin tax'), residentGuides.WI);
}

function calculateMissouri(wages, periods, state, bonus) {
  const deductions = {single:16100, married:32200, head:24150};
  const filing = state.filing ?? 'single';
  if (!Object.hasOwn(deductions, filing)) throw new RangeError('Choose an MO W-4 filing status.');
  const taxable = Math.max(0, wages * periods - deductions[filing]);
  let annual = Math.max(0, taxable - 9436) * .047;
  for (const [index, rate] of [.02, .025, .03, .035, .04, .045].entries()) {
    const slice = Math.max(0, Math.min(1348, taxable - (index + 1) * 1348));
    annual += slice * rate;
  }
  let tax = (bonus ? wages * .047 : annual / periods) + amount(state.additional, 'additional Missouri tax');
  if (state.moElection === 'fixed') tax = amount(state.fixedTax, 'MO W-4 line 3');
  if (state.moElection === 'exempt') tax = 0;
  return incomeTaxOnly('Missouri income tax', Math.round(tax), residentGuides.MO);
}

const massachusettsFactors = {
  52: {base:66, each:19, minimum:154, head:2.31, blind:2.12},
  26: {base:131, each:38, minimum:308, head:4.62, blind:4.23},
  24: {base:141, each:42, minimum:333, head:5, blind:4.58},
  12: {base:284, each:83, minimum:667, head:10, blind:9.17},
};

function calculateMassachusetts(input, wages, periods, state) {
  const factors = massachusettsFactors[periods];
  if (!factors) throw new RangeError('Choose a supported Massachusetts payroll frequency.');
  const exemptions = count(state.allowances, 'M-4 exemptions');
  const blind = count(state.blind, 'blindness exemptions');
  if (blind > 2) throw new RangeError('Choose up to two M-4 blindness exemptions.');
  const prior = state.priorMethod === 'entered' ? amount(state.priorFica, 'prior FICA deduction') :
    (input.exemptSS ? 0 : amount(input.priorSocialSecurityWages, 'prior Social Security wages') * .062) +
    (input.exemptMedicare ? 0 : amount(input.priorMedicareWages, 'prior Medicare wages') * .0145);
  const fica = Math.min(amount(input.employeeFica, 'employee FICA'), Math.max(0, 2000 - prior));
  const deduction = exemptions ? factors.base + factors.each * exemptions : 0;
  const taxable = Math.max(0, wages - fica - deduction);
  const incomeTax = .05 * taxable + .04 * Math.max(0, taxable - 1107750 / periods);
  const credits = (state.head ? factors.head : 0) + blind * factors.blind;
  const skip = state.exempt || (exemptions > 0 && wages < factors.minimum);
  const tax = skip ? 0 : Math.max(0, incomeTax - credits) + amount(state.additional, 'additional Massachusetts tax');
  const result = incomeTaxOnly('Massachusetts income tax', tax, residentGuides.MA);
  let eligible = input.gross;
  for (const benefit of input.benefits ?? []) {
    if (benefit.type.includes('403b')) eligible -= amount(benefit.amount, '403(b) contribution');
  }
  const remaining = Math.max(0, 184500 - amount(input.priorWages, 'prior PFML wages'));
  let premium = Math.min(eligible, remaining) * .0046;
  if (state.pfml === 'none') premium = 0;
  if (state.pfml === 'entered') premium = amount(state.pfmlAmount, 'paid leave contribution');
  result.lines.push(line('Massachusetts paid leave', premium));
  return result;
}

function calculateResident2026(code, input, wages, periods, state) {
  const sources = residentGuides[code];
  if (payStubMethod(state) === 'manual' || usePayStub(code, input.bonus, input.nonresident)) {
    return { ...manualWithholding(state, 'Use state, local and insurance deductions from one paycheck for this election.'), sources };
  }
  if (code === 'IN') return calculateIndiana(input, wages, periods, state);
  if (code === 'MD') return calculateMaryland(wages, periods, state, input.bonus);
  if (code === 'OH') {
    const taxable = wages * periods - count(state.allowances, 'IT 4 exemptions') * 650;
    const schedule = input.payDate >= '2026-08-01'
      ? [[0,.016,0],[26050,.0299,416.80],[100000,.034,2627.91]]
      : [[0,.01775,0],[26050,.0299,462.39],[100000,.0364,2673.50]];
    const tax = bracketTax(schedule, taxable) / periods + amount(state.additional, 'additional Ohio tax');
    return incomeTaxOnly('Ohio income tax', state.exempt ? 0 : tax, sources);
  }
  if (code === 'MA') return calculateMassachusetts(input, wages, periods, state);
  if (code === 'WI') return calculateWisconsin(wages, periods, state);
  if (code === 'MO') return calculateMissouri(wages, periods, state, input.bonus);
  const michigan = code === 'MI';
  let deduction = 3360;
  if (michigan) deduction = input.bonus ? 0 : count(state.allowances, 'MI-W4 exemptions') * 5900;
  const tax = Math.max(0, wages - deduction / periods) * (michigan ? .0425 : .035);
  const lines = [line(michigan ? 'Michigan income tax' : 'Kentucky income tax',
    state.exempt ? 0 : tax + amount(state.additional, 'extra state withholding'))];
  if (state.localChoice === 'entered' && Number(state.localAmount) > 0) {
    lines.push(line(michigan ? 'City income tax (entered)' : 'Local occupational taxes (entered)', amount(state.localAmount, 'local withholding')));
  } else if (state.localChoice !== 'none') {
    return { lines, sources, coverage: 'partial', notice: michigan
      ? 'City withholding is pending. Enter the total for your home and work cities or confirm no city tax is withheld.'
      : 'Local occupational taxes are pending. Enter the total for your taxing districts or confirm no local tax is withheld.' };
  }
  return { lines, sources, coverage: 'complete', notice: '' };
}

function calculateNC(state, wages, periods, bonus, nonresident) {
  if (bonus || nonresident || ncMethod(state) === 'manual') {
    const result = manualWithholding(state, 'Enter state deductions from one check. Automatic North Carolina estimates cover regular wages under NC-4 and NC-4 EZ.');
    return { ...result, sources: [ncGuide] };
  }
  const deduction = state.filing === 'head' ? 19125 : 12750;
  const allowances = count(state.allowances, 'NC-4 allowances');
  const annualTaxable = Math.max(0, wages * periods - deduction - 2500 * allowances);
  const withholding = Math.round(annualTaxable * 0.0409 / periods);
  const extraTax = amount(state.additional, 'additional North Carolina withholding');
  return incomeTaxOnly('North Carolina income tax', state.exempt ? 0 : withholding + extraTax, [ncGuide]);
}

function calculateIL({ year, state, incomeTaxWages, periods, supplemental }) {
  const annualAllowances = count(state.allowances, 'IL-W-4 line 1') * (year === 2026 ? 2925 : 2850)
    + count(state.extraAllowances, 'IL-W-4 line 2') * 1000;
  const taxable = Math.max(0, incomeTaxWages - (supplemental ? 0 : annualAllowances / periods));
  const url = year === 2026 ? 'https://tax.illinois.gov/forms/withholding/currentyear/il-700-t-withholding-guide-tables.html'
    : 'https://tax.illinois.gov/forms/withholding/2025.html';
  return incomeTaxOnly('Illinois income tax', taxable * .0495 + amount(state.additional, 'additional Illinois tax'),
    [source('Illinois DOR · IL-700-T', url)]);
}

function calculateIA({ year, state, incomeTaxWages, periods, supplemental }) {
  const deductions = year === 2026 ? { other: 13000, married: 26000, head: 19500 }
    : { other: 12000, married: 24050, head: 18050 };
  const status = state.filing ?? 'other';
  if (!Object.hasOwn(deductions, status)) throw new RangeError('Choose an Iowa filing status.');
  let tax = incomeTaxWages * .038;
  if (!supplemental) {
    const deduction = money(deductions[status] / periods);
    const allowance = amount(state.allowanceDollars, 'IA W-4 allowances') / periods;
    tax = Math.max(0, (incomeTaxWages - deduction) * .038 - allowance);
  }
  return incomeTaxOnly('Iowa income tax', state.exempt ? 0 : tax + amount(state.additional, 'additional Iowa tax'),
    [source('Iowa DOR · Withholding formula', 'https://revenue.iowa.gov/media/' + (year === 2026 ? '53' : '61') + '/download')]);
}

function calculateLA({ year, state, incomeTaxWages, periods }) {
  const units = Number(state.deduction ?? 0);
  if (![0, 1, 2].includes(units)) throw new RangeError('Choose a Louisiana L-4 standard deduction.');
  const deduction = units * (year === 2026 ? 12875 : 12500) / periods;
  const base = Math.max(0, incomeTaxWages - deduction) * .0309;
  const total = base + amount(state.additional, 'additional Louisiana tax') - amount(state.reduction, 'L-4 decrease');
  const url = year === 2026 ? 'https://dam.ldr.la.gov/taxforms/1306-1-26.pdf' : 'https://dam.ldr.la.gov/taxforms/1306%281_25%29.pdf';
  return incomeTaxOnly('Louisiana income tax', state.exempt ? 0 : total, [source('Louisiana DOR · R-1306', url)]);
}

function calculatePA({ state, gross, ficaWages, payDate }) {
  const lines = [
    line('Pennsylvania income tax', state.exempt ? 0 : ficaWages * .0307 + amount(state.additional, 'extra Pennsylvania tax')),
    line('Pennsylvania unemployment compensation', gross * .0007),
  ];
  const sources = [
    source('Pennsylvania DOR · Employer withholding', 'https://www.pa.gov/agencies/revenue/resources/tax-types-and-information/employer-withholding'),
    source('Pennsylvania DLI · Employee contributions', 'https://www.pa.gov/agencies/dli/resources/for-employers-and-educators/how-to-file/uc-tax/yearly-tax-highlights'),
    source('Pennsylvania DCED · Local tax lookup', 'https://apps.dced.pa.gov/Munstats-Public/FindLocalTax.aspx'),
  ];
  if (['philadelphia','phillyWork'].includes(state.locality)) {
    const resident = state.locality === 'philadelphia';
    const rate = philadelphiaRate(payDate,resident);
    lines.push(line('Philadelphia Wage Tax', gross * rate));
    sources.push(source('Philadelphia Revenue · Wage Tax', 'https://www.phila.gov/services/business-self-employment/business-taxes/wage-tax-employers/'));
    return { lines, sources, coverage: 'complete', notice: '' };
  }
  if (state.locality === 'none') return {lines, sources, coverage:'complete', notice:''};
  if (state.locality === 'other' && state.manualLocal > 0) {
    lines.push(line('Local income and services tax (entered)', amount(state.manualLocal, 'local tax')));
  }
  return { lines, sources, coverage: 'partial', notice: payDate?.startsWith('2026') ? 'Select your Pennsylvania work and home municipalities to include local taxes.' : 'Check the local income and services taxes with payroll for this pay date.' };
}

function calculateWA({ year, state, gross, priorWages }) {
  const tips = amount(state.tips, 'tips');
  if (tips > gross) throw new RangeError('Tips must be included in gross pay.');
  const pay = gross - tips;
  const cap = year === 2026 ? 184500 : 176100;
  const rate = year === 2026 ? .0113 * .7143 : .0092 * .7152;
  const paidLeaveWages = Math.min(pay, Math.max(0, cap - priorWages));
  const lines = [
    line('Washington Paid Leave', state.noPaidLeave ? 0 : paidLeaveWages * rate),
    line('WA Cares', state.noCares ? 0 : pay * .0058),
  ];
  if (state.industrialCoverage === 'entered') {
    lines.push(line('Washington workers’ compensation (entered)', amount(state.industrialAmount, 'workers’ compensation')));
  }
  const complete = ['none', 'entered'].includes(state.industrialCoverage);
  return {
    lines, coverage: complete ? 'complete' : 'partial',
    notice: complete ? '' : 'Check your pay stub for the employee workers’ compensation deduction for your job.',
    sources: [
      source('Washington · Paid Leave premium rates', 'https://paidleave.wa.gov/app/uploads/2025/10/Oct-25-Advisory-Presentation.pdf'),
      source('Washington · WA Cares premiums', 'https://wacaresfund.wa.gov/employers'),
      source('Washington L&I · Workers’ compensation rates', 'https://www.lni.wa.gov/insurance/rates-risk-classes/rates-for-workers-compensation/'),
    ],
  };
}

function localElections(state) {
  if (!state.city) return state;
  const elections = {...state, localChoice:'none', locality:'none', manualLocal:0};
  if (state.city.startsWith('locality:')) {
    elections.locality = state.city.slice('locality:'.length);
    if (elections.locality === 'other') elections.manualLocal = state.manualLocal;
  }
  return elections;
}

export function calculateJurisdiction(input) {
  const {workState, homeState = workState, state = {}} = input;
  const year = Number(input.year ?? String(input.payDate).slice(0,4));
  const selected = state.city;
  const elections = localElections(state);
  const result = calculatePayroll({...input, state:elections});
  if (workState === 'MD' && homeState === 'MD' && year === 2026 && !input.nonresident && payStubMethod(state) === 'automatic') return result;
  if (!selected) {
    if (year === 2026 && ['MO','OH'].includes(workState) && result.coverage === 'complete') {
      result.coverage = 'partial';
      result.notice = workState === 'OH' ? 'Choose a work municipality and home school district or confirm no local tax.' :
        'Choose Kansas City, St. Louis or no local tax in City and local taxes.';
    }
    return result;
  }
  if (![2025,2026].includes(year)) return result;
  if (selected.startsWith('locality:')) {
    const names = {nyc:'New York City', yonkers:'Yonkers', workYonkers:'Yonkers', nycWorkYonkers:'NYC + Yonkers',
      philadelphia:'Philadelphia', phillyWork:'Philadelphia'};
    return {...result, cityName:names[elections.locality]};
  }
  return addCityTaxes(result, {...input, state, homeState, payDate:input.payDate ?? year+'-01-01',
    gross:Number(input.gross), ficaWages:Number(input.ficaWages ?? input.gross),
    incomeTaxWages:Number(input.incomeTaxWages ?? input.gross)}, {amount, count, line, money});
}

function calculatePayroll(input) {
  const { workState: code, homeState = code, state = {}, supplemental = false, bonus = true } = input;
  const year = Number(input.year ?? String(input.payDate).slice(0, 4));
  const gross = amount(input.gross, 'gross pay');
  const incomeTaxWages = amount(input.incomeTaxWages ?? gross, 'state taxable pay');
  const ficaWages = amount(input.ficaWages ?? gross, 'insurance wages');
  const healthHsa = amount(input.healthHsa, 'pretax HSA contribution');
  const periods = amount(input.periods, 'pay periods per year');
  if (periods <= 0) throw new RangeError('Choose a pay frequency.');
  const name = jurisdictions.find(state => state.code === code)?.name ?? 'this location';
  if (![2025, 2026].includes(year)) return manualWithholding(state, `Automatic state withholding is unavailable for ${year}.`);
  const crossState = crossStateRule(code, homeState);
  if (crossState === 'manual') {
    return manualWithholding(state, state.city ? 'Enter state withholding and insurance from payroll for this work and residence combination.' : 'Automatic state and local withholding is unavailable for this work and residence combination.');
  }
  if (crossState === 'no-tax') {
    return { lines: [], coverage: 'complete', notice: 'Neither state withholds income tax on wages.', sources: [noTaxSource] };
  }
  if (crossState === 'reciprocal') {
    const agreement = source('Iowa DOR · Iowa–Illinois reciprocal agreement', 'https://revenue.iowa.gov/taxes/tax-guidance/individual-income-tax/iowa-illinois-reciprocal-agreement');
    if (!state.reciprocity) return { lines: [], coverage: 'unavailable', sources: [agreement], notice: 'Confirm the nonresidence certificate filed with your employer to apply Iowa–Illinois reciprocity.' };
    if (state.withholdResident === false) return { lines: [], coverage: 'complete', sources: [agreement], notice: 'Resident state withholding is turned off for this paycheck. The reciprocal agreement assigns wage income to your home state.' };
    const resident = calculatePayroll({ ...input, workState: homeState, homeState });
    return { ...resident, notice: 'Iowa–Illinois reciprocity applies the resident state’s withholding election.', sources: [agreement, ...resident.sources] };
  }
  if (crossState === 'california-work') {
    const result = calculateCA({ year, state, periods, incomeTaxWages, ficaWages, healthHsa, supplemental, bonus });
    return { ...result, notice: 'Assumes all services for this paycheck were performed in California.', sources: [
      ...result.sources, source('California FTB · Nonresident wages', 'https://www.ftb.ca.gov/file/personal/residency-status/part-year-and-nonresident.html'),
    ] };
  }
  if (code === 'CA') return calculateCA({ year, state, periods, incomeTaxWages, ficaWages, healthHsa, supplemental, bonus });
  if (code === 'PR') return calculatePuertoRico({ ...input, state, year, periods, gross, bonus: Boolean(input.bonus) });
  if (code === 'NY' && year === 2026) return calculateNY({ state, gross, incomeTaxWages, periods, supplemental });
  if (year === 2026 && Object.hasOwn(residentGuides, code)) return calculateResident2026(code, input, incomeTaxWages, periods, state);
  if (code === 'NC' && year === 2026) return calculateNC(state, incomeTaxWages, periods, Boolean(input.bonus), input.nonresident);
  if (code === 'IL') return calculateIL({ year, state, incomeTaxWages, periods, supplemental });
  if (code === 'IA') return calculateIA({ year, state, incomeTaxWages, periods, supplemental });
  if (code === 'LA') return calculateLA({ year, state, incomeTaxWages, periods });
  if (code === 'PA') return calculatePA({ state, gross, ficaWages, payDate: input.payDate ?? String(year) + '-01-01' });
  if (code === 'AZ') {
    const rate = Number(state.rate ?? 2);
    if (![0, .5, 1, 1.5, 2, 2.5, 3, 3.5].includes(rate)) throw new RangeError('Choose an Arizona Form A-4 rate.');
    return { lines: [line('Arizona income tax', incomeTaxWages * rate / 100 + amount(state.additional, 'additional Arizona tax'))],
      coverage: 'complete', notice: '', sources: [azElection] };
  }
  if (code === 'AK') {
    const remaining = Math.max(0, (year === 2026 ? 54200 : 51700) - amount(input.priorWages, 'prior Alaska UI wages'));
    let wages = incomeTaxWages;
    for (const benefit of input.benefits ?? []) {
      if (['roth401k', 'roth401kCatchup', 'roth403b', 'roth403bCatchup'].includes(benefit.type)) {
        wages -= amount(benefit.amount, 'Roth plan');
      }
      if (benefit.type === 'dependentFsa') wages += amount(benefit.amount, 'dependent care assistance');
    }
    return { lines: [line('Alaska unemployment insurance', state.exemptUi ? 0 : Math.min(Math.max(0, wages), remaining) * .005)],
      coverage: 'complete', notice: '', sources: [noTaxSource, akRates, akBenefits] };
  }
  if (code === 'WA') return calculateWA({ year, state, gross, priorWages: amount(input.priorWages, 'prior Washington Paid Leave wages') });
  if (noWageTax.has(code)) return { lines: [], coverage: 'complete', notice: `${name} has no state income tax on wages.`, sources: [noTaxSource] };
  const result = manualWithholding(state, state.city
    ? `Enter ${name} state withholding and insurance from your pay stub. Local deductions are shown separately.`
    : `Automatic state withholding for ${name} is unavailable for ${year}. Enter payroll amounts and check the city options.`);
  if (year === 2026 && withholdingGuides[code]) result.sources = [source(name+' withholding guidance', withholdingGuides[code])];
  return result;
}
