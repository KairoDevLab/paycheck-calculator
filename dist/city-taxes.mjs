import { municipalities, districts } from './ohio-rates.mjs';
import { paFields, paLocal, paNames } from './pennsylvania-local.mjs';

const michigan = {
  Albion:600, 'Battle Creek':750, 'Benton Harbor':750, 'Big Rapids':600, Detroit:600,
  'East Lansing':600, Flint:600, 'Grand Rapids':600, Grayling:3000, Hamtramck:600,
  'Highland Park':600, Hudson:1000, Ionia:700, Jackson:600, Lansing:600, Lapeer:600,
  Muskegon:600, 'Muskegon Heights':600, Pontiac:600, 'Port Huron':600, Portland:1000,
  Saginaw:1000, Springfield:750, Walker:600,
};
const michiganRates = {Detroit:.024, 'Grand Rapids':.015, 'Highland Park':.02};
const weeklyFees = {
  Charleston: [3, 'https://www.charlestonwv.gov/sites/default/files/documents/2026-03/New%20Business%20Handbook%2012.25.pdf#page=10'],
  Huntington: [5, 'https://cityofhuntington.com/business/taxes-and-fees/city-service-fee/'],
  Morgantown: [3, 'https://www.morgantownwv.gov/DocumentCenter/View/5350/MSF-Blank-Filing-Form'],
  Parkersburg: [2.5, 'https://parkersburgwv.gov/departments/finance/fees.php'],
  Weirton: [5, 'https://www.cityofweirton.com/DocumentCenter/View/68/Municipal-Service-Fee-Administrative-Regulations-PDF'],
  Wheeling: [2, 'https://www.wheelingwv.gov/media/Finance/City%20Service%20Fee/City%20Service%20Fee%20-%20Overview.pdf'],
};
const monthlyFees = {
  Denver: [500, 5.75, 'https://denvergov.org/files/assets/public/v/4/finance/documents/treasury/tax-guides/2026/taxguidetopic61_occupationalprivilegetaxes.pdf'],
  Glendale: [750, 5, 'https://www.glendale.co.us/355/Occupational-Privilege-Tax'],
  'Greenwood Village': [250, 2, 'https://greenwoodvillage.com/1220/Occupational-Privilege-Tax-OPT'],
  Sheridan: [500, 3, 'https://www.ci.sheridan.co.us/288/Occupational-Privilege-Tax'],
};
const alabamaRates = {Auburn:.01, Bessemer:.01, Birmingham:.01, Gadsden:.02, Opelika:.01};
const alabamaSurvey = {
  Attalla:.02, 'Bear Creek':.01, Brilliant:.01, Fairfield:.01, Glencoe:.02, Goodwater:.0075, Guin:.01,
  Hackleburg:.01, Haleyville:.01, Hamilton:.01, Leeds:.01, Lynn:.01, Midfield:.01, Mosses:.01,
  'Rainbow City':.02, 'Red Bay':.005, Shorter:.01, Southside:.02, Sulligent:.01, Tuskegee:.02,
};
const kentuckyCities = {
  'Bowling Green':.02, Covington:.0245, Florence:.02, Frankfort:.0195, Owensboro:.0178, Paducah:.02, Richmond:.02,
};
const cities = {
  AL: Object.keys({...alabamaRates,...alabamaSurvey}).sort(), CO: Object.keys(monthlyFees), DE:['Wilmington'],
  KY:['Lexington-Fayette','Louisville Metro',...Object.keys(kentuckyCities)].sort(), MI:Object.keys(michigan), MO:['Kansas City','St. Louis'],
  OR:['Eugene','Portland Metro / Multnomah County'], WV:Object.keys(weeklyFees),
};
const ohioCities = Object.entries(municipalities).sort((a,b) => a[1].name.localeCompare(b[1].name));
const ohioSchools = Object.entries(districts).sort((a,b) => a[1].name.localeCompare(b[1].name));
const percent = rate => Number((rate * 100).toFixed(4)) + '%';
export const localSources = {
  AL: ['Alabama occupational taxes and municipal forms', 'https://www.pfml.org/local-payroll-taxes/alabama-occupational-tax/'],
  Opelika: ['Opelika · Rate reduction','https://www.opelika-al.gov/m/newsflash/Home/Detail/1092'],
  DE: ['Wilmington · Wage tax', 'https://www.wilmingtonde.gov/home/showpublisheddocument/12252/638507503828470000'],
  KY: ['Kentucky · Occupational tax forms by district','https://web.sos.ky.gov/occupationaltax/'],
  'Louisville Metro': ['Louisville Metro · Occupational taxes', 'https://louisvilleky.gov/sites/default/files/2022-12/W-1_instructions_20221201.pdf'],
  'Lexington-Fayette':['Lexington-Fayette · Occupational tax','https://www.lexingtonky.gov/working/business-licensing-taxes/occupational-license-fee-rates-current-forms'],
  MI: ['Michigan · City rates and exemptions', 'https://www.grandrapidsmi.gov/departments/fiscal-services/income-tax/other-michigan-cities-with-income-tax/'],
  OH: ['Ohio · The Finder — verify municipality and school district', 'https://thefinder.tax.ohio.gov/'],
  Eugene: ['Eugene · Employee payroll tax', 'https://www.eugene-or.gov/4863/Employee-Payroll-Tax'],
  'Portland Metro / Multnomah County':['Portland · Payroll withholding','https://www.portland.gov/revenue/withholding'],
  PA: ['Pennsylvania · Find local rates by address', 'https://apps.dced.pa.gov/Munstats-Public/FindLocalTax.aspx'],
  'Kansas City': ['Kansas City · Earnings tax', 'https://www.kcmo.gov/city-hall/departments/finance/earnings-tax'],
  'St. Louis': ['St. Louis · Earnings tax', 'https://www.stlouis-mo.gov/government/departments/collector/earnings-tax/individual-earnings-tax-info.cfm'],
};
const alabamaSource = ['Alabama League of Municipalities · Rate survey','https://www.almonline.org/TaxRates.aspx'];

export function citySource(code, city) {
  if (code === 'AL' && Object.hasOwn(alabamaSurvey,city)) return alabamaSource;
  return localSources[city] ?? localSources[code];
}

export function cityNames(code) {
  if (code === 'MD') return ['Baltimore City','Baltimore County'];
  if (code === 'OH') return ohioCities.map(([,city]) => city.name);
  if (code === 'NY') return ['New York City', 'NYC', 'Yonkers'];
  if (code === 'PA') return paNames;
  return cities[code] ?? [];
}

export function cityOptions(code, date) {
  if (!date?.startsWith('2026')) return [];
  if (code === 'PA') return [['paRegister','Find by municipality and school district']];
  if (code === 'OH') return ohioCities.filter(([,city]) => !city.start || date >= city.start)
    .map(([id,city]) => [id, city.name+' · '+percent(city.rate)+(city.name === 'Shawnee Hills' ? ' ('+id+')' : '')]);
  return (cities[code] ?? []).map(name => [name, name]);
}

export function cityFields(code, model, {select, number, checkbox}) {
  const state = model.state ?? {};
  const city = state.city;
  const fields = [];
  if (city === 'paRegister' && code === 'PA') return paFields(model, {select,number});
  if (city === 'paEit') return [
    {type:'text', key:'cityName', label:'Pennsylvania municipality'},
    {...number('homeRate','Total resident EIT rate (%)','0.0001'),max:100},
    {...number('workRate','Work nonresident EIT rate (%)','0.0001'),max:100},
    number('servicesTax','Local services tax this check ($)'),
    checkbox('ratesChecked','I checked both rates and the local services tax for this paycheck'),
  ];
  if (city === 'custom') {
    fields.push({type:'text', key:'cityName', label:'City or district name'},
      select('cityBasis', 'Apply local rate to', [['gross', 'Gross pay'], ['taxable', 'Federal taxable pay'], ['fica', 'Medicare wages'], ['entered', 'Enter local taxable wages']]),
      {...number('cityRate', 'Local rate (%)', '0.0001'), max:100}, number('cityFixed', 'Flat amount per check ($)'));
    if (state.cityBasis === 'entered') fields.push(number('cityWages', 'Local taxable wages ($)'));
    return fields;
  }
  if (!city || city === 'none') return fields;
  if (code === 'KY' && Object.hasOwn(kentuckyCities,city)) return [
    {...number('cityShare','Pay earned in city (%)'),max:100,default:100},
    number('districtAmount','Other county and school deductions ($)'),
    checkbox('districtChecked','I checked the city deduction and any other local taxes after credits'),
  ];
  if (['MO','DE','KY','MI'].includes(code)) {
    fields.push(select('cityRole', 'Residence and work', [
      ['unknown', 'Choose your situation'], ['resident', code === 'KY' ? 'Live and work in '+city : 'City resident'],
      ['work', code === 'MI' ? 'Nonresident · primary work city' : 'Nonresident · work in city'],
    ]));
    if (state.cityRole === 'work' || code === 'KY') fields.push({...number('cityShare','Pay earned in city (%)'), min:code === 'MI' ? 25 : 0, max:100, default:100});
    if (code === 'MI') {
      fields.push(number('cityExemptions', 'City withholding exemptions', '1'));
      if (state.cityRole === 'resident') fields.push(select('otherCity','Other Michigan work city', [
        ['none','No other city withholding'], ...Object.keys(michigan).filter(name => name !== city).map(name => [name,name]),
      ]));
    }
  }
  if (code === 'OH' && model.workState === model.homeState) {
    fields.push(select('school', 'Home school district', [
      ['unknown','Choose a district'], ['none','No school district tax'],
      ...ohioSchools.map(([id,d]) => [id, d.name+' · '+id+' · '+percent(d.rate)]),
    ]));
    fields.push(number('residentLocal', 'Extra home city withholding ($)'));
  }
  if (code === 'CO') fields.push(number('monthWages','Prior city wages this month ($)'),
    checkbox('feePaid','Employee fee already paid this month'));
  if (code === 'WV') {
    fields.push({...number('weeks','Weeks subject to fee this check','1'), max:6,
      default:({weekly:1,biweekly:2})[model.frequency] ?? 0});
    if (city === 'Weirton' && model.payDate >= '2026-05-17') {
      fields.push(number('oldWeeks','Of these, weeks before May 17, 2026','1'));
    }
  }
  if (city === 'Eugene') fields.push(number('overtimePay','Overtime included in gross ($)'));
  if (city === 'Portland Metro / Multnomah County') {
    fields.push(select('portlandArea','Worksite tax districts',[
      ['','Choose covered districts'],['both','Metro and Multnomah County'],['metro','Metro only'],['county','Multnomah County only'],
    ]));
    fields.push(number('localAnnual','Annual taxable wages in those districts ($)'));
  }
  if (code === 'AL') fields.push({...number('cityShare','Pay earned in city (%)'),max:100,default:100});
  if (code === 'AL' && Object.hasOwn(alabamaSurvey,city)) fields.push(
    checkbox('confirmedRate','I verified the surveyed '+percent(alabamaSurvey[city])+' rate for my wages and pay date'));
  return fields;
}

export function addCityTaxes(result, input, {amount, count, line, money}) {
  const {workState:code, state, gross, periods, incomeTaxWages:wages, ficaWages, payDate} = input;
  const {city,cityRole} = state;
  const pending = message => {
    if (result.coverage === 'complete') result.coverage = 'partial';
    result.notice = [result.notice,message].filter(Boolean).join(' ');
    return result;
  };
  const add = (label, value) => {
    result.lines.push(line(label, value));
    if (result.coverage === 'unavailable') result.coverage = 'partial';
  };
  const cite = ([label,url]) => {
    if (!result.sources.some(item => item.url === url)) result.sources = [...result.sources,{label,url}];
  };
  if (code === 'PA' && city === 'paRegister') return paLocal(input,{add,cite,pending,amount},result);
  if (code === 'PA' && city === 'paEit') {
    const name = String(state.cityName ?? '').trim().slice(0,60);
    const rate = Math.max(amount(state.homeRate,'resident EIT rate'),amount(state.workRate,'workplace EIT rate'));
    if (rate > 100) throw new RangeError('Check both Pennsylvania local rates.');
    if (!name || !state.ratesChecked) return pending('Verify your municipality, both EIT rates and the services tax using the Pennsylvania address lookup.');
    result.cityName = name;
    add(name+' EIT · '+rate+'%',ficaWages * rate / 100);
    add('Local services tax (entered)',amount(state.servicesTax,'local services tax'));
    cite(['Pennsylvania · Local withholding rules','https://dced.pa.gov/local-government/local-income-tax-information/local-withholding-tax-faqs/']);
    return result;
  }
  if (city === 'custom') {
    const name = String(state.cityName ?? '').trim().slice(0,60);
    result.cityName = name;
    const rate = amount(state.cityRate, 'local tax rate');
    const fixed = amount(state.cityFixed, 'local amount');
    if (rate > 100) throw new RangeError('Enter a local rate from 0 to 100%.');
    if (!name || !(rate || fixed)) return pending('Enter the locality name and its rate or deduction per paycheck.');
    const basis = {gross, taxable:wages, fica:ficaWages, entered:state.cityWages}[state.cityBasis ?? 'gross'];
    if (rate && state.cityBasis === 'entered' && !Number(basis)) return pending('Enter local taxable wages.');
    add(name+' (entered)', amount(basis,'city taxable wages') * rate / 100 + fixed);
    return result;
  }
  if (!city || city === 'none') return result;
  if (!payDate?.startsWith('2026')) throw new RangeError('Choose a city rule for the selected tax year.');
  if (code === 'OH') {
    cite(localSources.OH);
    const place = municipalities[city];
    if (city !== 'noMunicipal') {
      if (!Object.hasOwn(municipalities,city) || payDate < place.start) throw new RangeError('Choose an Ohio municipality for this pay date.');
      result.cityName = place.name;
      add(place.name+' · '+percent(place.rate), ficaWages * place.rate);
      cite(['Ohio · Qualifying wages', 'https://codes.ohio.gov/ohio-revised-code/section-718.01']);
    }
    if (input.homeState !== code) return result;
    if (state.residentLocal) add('Home city (entered)', amount(state.residentLocal, 'home city withholding'));
    if (state.school === 'none') return result;
    if (!Object.hasOwn(districts,state.school)) return pending('Choose your home school district or confirm no district tax.');
    const district = districts[state.school];
    const exemption = district.earned ? 0 : count(state.allowances, 'Ohio IT 4 exemptions') * ({52:12.50,26:25,24:27.08,12:54.17})[periods];
    add(district.name+' · '+state.school, (wages - exemption) * district.rate);
    cite(['Ohio · School district formula', 'https://dam.assets.ohio.gov/image/upload/tax.ohio.gov/forms/school_district_income/generic/SDIT_Computer_Formula.pdf']);
    return result;
  }
  if (!cities[code]?.includes(city)) throw new RangeError('Select a city in your work state.');
  result.cityName = city;
  const source = citySource(code,city);
  if (source) cite(source);
  if (code === 'KY' && Object.hasOwn(kentuckyCities,city)) {
    cite(['National Finance Center · Kentucky city withholding','https://help.nfc.usda.gov/bulletins/2026/1769804374.htm']);
    const share = amount(state.cityShare ?? 100,'city share') / 100;
    if (share > 1) throw new RangeError('Check the percentage of pay earned in the city.');
    if (input.bonus) return pending('Enter the actual local deduction for a separate bonus.');
    const capped = city === 'Covington' || city === 'Florence';
    const annual = gross * share * periods;
    const rate = kentuckyCities[city];
    add(city+' · '+percent(rate),(capped ? Math.min(184500,annual) : annual) * rate / periods);
    if (state.districtAmount) add('Other local taxes (entered)',amount(state.districtAmount,'other local deductions'));
    if (!state.districtChecked) return pending('Check county and school taxes after credits. If payroll does not withhold this city tax, select another option.');
    return result;
  }
  if (code === 'AL' && Object.hasOwn(alabamaSurvey,city) && !state.confirmedRate) {
    return pending('Confirm the surveyed local rate with payroll or enter the current deduction.');
  }
  const resident = cityRole === 'resident';
  if (['MI','MO','DE','KY'].includes(code)) {
    if (!resident && cityRole !== 'work') return pending('Choose whether you live or only work in '+city+'.');
    if (resident && input.homeState !== code) return pending('A city resident must live in the selected state.');
  }
  const share = resident && code !== 'KY' ? 1 : amount(state.cityShare ?? 100, 'city share') / 100;
  if (share > 1 || (code === 'MI' && share < .25)) throw new RangeError('Check the percentage of pay earned in the city.');
  if (code === 'MI') {
    const rate = michiganRates[city] ?? .01;
    const exemption = input.bonus ? 0 : count(state.cityExemptions, 'city exemptions');
    const base = (name, share) => Math.max(0, gross * share - money(michigan[name] / periods) * exemption);
    const work = state.otherCity;
    let otherRate = 0;
    if (resident && work && work !== 'none' && work !== city) {
      if (!Object.hasOwn(michigan,work)) throw new RangeError('Choose a Michigan work city.');
      otherRate = (michiganRates[work] ?? .01) / 2;
      add(work+' nonresident · '+percent(otherRate), base(work,1) * otherRate);
    }
    const applied = resident ? Math.max(0, rate - otherRate) : rate / 2;
    add(city+(resident ? ' resident' : ' nonresident')+' · '+percent(applied),base(city,share) * applied);
    cite(['Michigan · City withholding law', 'https://www.legislature.mi.gov/documents/mcl/pdf/mcl-141-651.pdf']);
    if (city === 'Detroit' || work === 'Detroit') cite(['Detroit · DW-4 payroll method', 'https://www.michigan.gov/taxes/-/media/Project/Websites/taxes/Forms/City-Withholding/TY2026/5469_ty2026.pdf']);
  } else if (code === 'CO') {
    const [threshold, fee, url] = monthlyFees[city];
    const month = amount(state.monthWages,'prior city wages') + gross;
    cite([city+' · Occupational privilege tax',url]);
    if (city === 'Glendale' && month === 750 && !state.feePaid) return pending('Confirm Glendale’s $750 boundary with payroll and enter the actual local fee.');
    const applies = city === 'Sheridan' ? month > threshold : month >= threshold;
    add(city+' monthly employee fee', !state.feePaid && applies ? fee : 0);
  } else if (code === 'WV') {
    const [fee,url] = weeklyFees[city];
    cite([city+' · Service fee', url]);
    const weeks = count(state.weeks ?? ({52:1,26:2})[periods], 'weeks subject to the fee');
    if (weeks > 6 || !weeks) return pending('Enter the weeks subject to the city fee on this check.');
    let charge = fee * weeks;
    if (city === 'Weirton') {
      const prior = payDate < '2026-05-17' ? weeks : count(state.oldWeeks,'prior weeks');
      if (prior > weeks) throw new RangeError('Prior weeks cannot exceed the weeks on this check.');
      charge = 2 * prior + fee * (weeks - prior);
    }
    add(city+' service fee',charge);
  } else if (city === 'Lexington-Fayette') {
    add('Lexington-Fayette · 2.25%',gross * share * .0225);
    if (resident) add('Fayette County schools · 0.5%',gross * share * .005);
    cite(['Fayette County Public Schools · Resident tax','https://www.fcps.net/community/tax-collection-office']);
  } else if (city === 'Portland Metro / Multnomah County') {
    const annual = amount(state.localAnnual,'annual local wages');
    const area = state.portlandArea;
    if (input.bonus) return pending('Use the actual Metro and county amount withheld on a separate bonus.');
    if (!annual || !['both','metro','county'].includes(area)) return pending('Select your worksite districts and enter annual taxable wages for equal paycheck withholding.');
    const excess = Math.max(0,annual - 200000);
    if (area !== 'county') {
      add('Metro supportive housing',excess * .01 / periods);
      cite(['Metro · Employer payroll options','https://www.oregonmetro.gov/what-metro-does/housing-and-homelessness/supportive-housing-services/pay-my-shs-taxes/shs-taxes-faq']);
    }
    if (area !== 'metro') {
      add('Multnomah Preschool for All',(excess + Math.max(0,annual - 400000)) * .015 / periods);
      cite(['Multnomah County · Annual payroll method','https://multco.us/file/preschool_for_all_faq/download']);
    }
  } else if (code === 'OR') {
    const overtime = amount(state.overtimePay, 'overtime wages');
    if (overtime > gross) throw new RangeError('Overtime exceeds gross wages.');
    const current = payDate >= '2026-07-01';
    const threshold = current ? {52:622,26:1244,24:1348,12:2695} : {52:602,26:1204,24:1304,12:2609};
    const subject = current ? gross - overtime > threshold[periods] : gross - overtime >= threshold[periods];
    add('Eugene employee payroll tax', subject ? wages * .0044 : 0);
  } else {
    const rate = {MO:.01, DE:.0125, AL:alabamaRates[city] ?? alabamaSurvey[city], KY:resident ? .022 : .0145}[code];
    add(city+' · '+percent(rate), (code === 'MO' ? wages : gross) * share * rate);
  }
  return result;
}
