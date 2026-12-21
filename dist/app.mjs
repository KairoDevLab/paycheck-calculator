import { paycheckSnapshot, changePerCheck } from './comparison.mjs';
import { bindFormChanges } from './form-change.mjs';
import { installPayCalendar, payDateField } from './pay-date.mjs';
import { recordEstimate } from './analytics.mjs';
import { calculate, periodsByFrequency } from './engine.mjs';
import { withholdingGuides } from './state-withholding-links.mjs';
import { jurisdictions, fieldsForState } from './jurisdictions.mjs';
import { citySource } from './city-taxes.mjs';

const $ = id => document.getElementById(id);
const dollars = n => n.toLocaleString('en-US', {style:'currency',currency:'USD'});
const compact = n => Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const frequencies = {weekly:'Weekly',biweekly:'Every two weeks',semimonthly:'Twice a month',monthly:'Monthly'};
const salaryBases = {annual:'Annual salary',period:'One paycheck'};
const types = {salary:'Salary',hourly:'Hourly',overtime:'Overtime (1.5×)',double:'Double time (2×)'};
const health = {medical:'Medical',dental:'Dental',vision:'Vision',healthFsa:'Healthcare FSA',dependentFsa:'Dependent care FSA',hsa:'Healthcare HSA'};
const retirement = {traditional401k:'Traditional 401(k)',roth401k:'Roth 401(k)',traditional403b:'Traditional 403(b)',roth403b:'Roth 403(b)'};
for (const [key,name] of Object.entries(retirement)) retirement[key+'Catchup']=name+' catch-up';
const stateNames = Object.fromEntries(jurisdictions.map(s=>[s.code,s.name]));
const modern = {single:'Single or married filing separately',married:'Married filing jointly or qualifying surviving spouse',head:'Head of household'};
const legacy = {single:'Single',married:'Married',marriedHigher:'Married, withhold at higher single rate'};
const today = new Date();
const day = new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
const newRetirement = () => ({type:'traditional401k',method:'percent',amount:0,includeInNet:false});
const landingState = document.body.dataset.workState || 'WA';
const model = {
  mode:'gross',frequency:'biweekly',payDate:day,workState:landingState,homeState:landingState,differentHome:false,state:{},
  earnings:[{type:'salary',method:'annual',amount:78000,hours:40}],
  benefits:Object.keys(health).map(type=>({type,method:'dollars',amount:0,includeInNet:false})),
  federal:{status:'single',legacy:false,nonresident:false,multipleJobs:false,dependentCredit:0,otherIncome:0,deductions:0,extra:0,allowances:0,exemptFit:false,exemptSS:false,exemptMedicare:false},
  ytd:{ss:0,medicare:0,supplemental:0,state:0},grossAmount:3000,grossBasis:'period',payType:'salary',flatBonus:false,
};
const original = structuredClone(model);
const examples = {
  '#biweekly-example': {grossBasis:'annual', grossAmount:78000, frequency:'biweekly'},
  '#semimonthly-example': {grossBasis:'annual', grossAmount:78000, frequency:'semimonthly'},
  '#washington-example': {workState:'WA', homeState:'WA'},
};
if (Object.hasOwn(examples, location.hash)) {
  Object.assign(model, examples[location.hash], {payDate:'2026-12-07'});
}
const example = new URLSearchParams(location.search).get('example');
if (document.body.dataset.workState && (example === 'state-wage' || location.hash === '#state-wage')) {
  model.grossAmount = Number(document.body.dataset.exampleGross);
  model.payDate = document.body.dataset.exampleDate;
} else if (landingState === 'WA' && example === 'washington') {
  model.payDate = '2026-12-07';
}
let active=location.hash === '#city-tax' ? 'location' : 'pay', updatedTimer;
const read=path=>path.split('.').reduce((value,key)=>value?.[key],model);
function assign(path,value) {
  const parts=path.split('.'), last=parts.pop();
  parts.reduce((value,key)=>value[key],model)[last]=value;
}
function field(label,path,{type='number',min=0,max,step='0.01',fallback='',suffix=''}={}) {
  const bounds='min="'+min+'" step="'+step+'"'+(max===undefined?'':' max="'+max+'"');
  return '<label class="field"><span>'+esc(label)+'</span><input type="'+type+'" '+bounds+' data-path="'+path+'" value="'+esc(read(path)??fallback)+'" inputmode="decimal">'+suffix+'</label>';
}
function select(label,path,choices,fallback) {
  const value=read(path)??fallback;
  const items=Array.isArray(choices)?choices:Object.entries(choices).map(([value,label])=>({value,label}));
  return '<label class="field"><span>'+esc(label)+'</span><select data-path="'+path+'">'+items.map(x=>'<option value="'+esc(x.value)+'"'+(String(x.value)===String(value)?' selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select></label>';
}
const check=(label,path,fallback=false)=>'<label class="check"><input type="checkbox" data-path="'+path+'"'+((read(path)??fallback)?' checked':'')+'><span>'+esc(label)+'</span></label>';
const segment=(label,path,values)=>'<div class="segmented" role="group" aria-label="'+esc(label)+'">'+Object.entries(values).map(([key,title])=>'<button type="button" data-set="'+path+'" data-value="'+key+'" aria-pressed="'+(String(read(path))===key)+'">'+esc(title)+'</button>').join('')+'</div>';
const fields=(...items)=>'<div class="fields">'+items.join('')+'</div>';
const action=(label,name)=>'<button type="button" class="line-button" data-action="'+name+'">'+esc(label)+'</button>';
const advanced=(title,...body)=>'<details class="advanced"><summary>'+esc(title)+'</summary>'+body.join('')+'</details>';
const paths={
 pay:'<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M8 8h8m-8 4h1m3 0h1m3 0h.2M8 16h1m3 0h1m3 0h.2"/>',
 federal:'<path d="m2 8 10-6 10 6H2Zm2 12h16M6 10v7m4-7v7m4-7v7m4-7v7M2 22h20"/>',
 location:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 benefits:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
 arrow:'<path d="m9 5 7 7-7 7"/>'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
const names={pay:'Pay details',federal:'Federal withholding',location:'State and local taxes',benefits:'Benefits'};
function summaries() {
  const first=model.earnings[0];
  const grossLabel=model.mode==='gross'?dollars(Number(model.grossAmount))+(model.grossBasis==='annual'?' gross per year':' gross per paycheck'):model.earnings.length>1?model.earnings.length+' earnings':first.type==='salary'?'$'+compact(first.amount)+(first.method==='annual'?' per year':' per paycheck'):'$'+compact(first.amount)+' per hour';
  const adjustments=model.benefits.filter(b=>Number(b.amount)>0);
  const b=adjustments[0];
  return {
    pay:grossLabel+' · '+frequencies[model.frequency],
    federal:model.flatBonus&&model.mode==='gross'&&model.payType==='bonus'?'Supplemental bonus withholding':(model.federal.exemptFit?'Income tax exempt':({single:'Single',married:'Married',head:'Head of household',marriedHigher:'Married at single rate'}[model.federal.status]))+' · '+(model.federal.extra?dollars(Number(model.federal.extra))+' extra per check':model.federal.legacy?'Legacy W-4':'W-4'),
    location:stateNames[model.workState]+(model.differentHome?' · Lives in '+stateNames[model.homeState]:'')+' · '+(currentPaycheck?.city || 'City and local taxes'),
    benefits:b?(adjustments.length>1?adjustments.length+' deductions':(health[b.type]||retirement[b.type])+' · '+(b.method==='percent'?compact(b.amount)+'%':dollars(Number(b.amount)))):'None added',
  };
}
function earningsRow(row,i) {
  const path='earnings.'+i+'.';
  const chooseType=i===0?segment('Pay type',path+'type',{salary:'Salary',hourly:'Hourly'}):select('Earning type',path+'type',types);
  const amount=row.type==='salary'?fields(select('Amount entered for',path+'method',salaryBases),field(row.method==='annual'?'Annual gross salary ($)':'Gross pay for one paycheck ($)',path+'amount')):
    fields(field(row.type==='hourly'?'Hourly rate ($)':'Base hourly rate ($)',path+'amount'),field('Hours',path+'hours'));
  return '<div class="repeat-row">'+chooseType+amount+(i>0?action('Remove earning','remove-earning-'+i):'')+'</div>';
}
function payForm() {
  const base=model.mode==='gross'?segment('Pay type','payType',{salary:'Salary',bonus:'Bonus'})+
    fields(model.payType==='salary'?select('Amount entered for','grossBasis',salaryBases):'',field(model.payType==='bonus'?'Gross bonus ($)':model.grossBasis==='annual'?'Annual gross salary ($)':'Gross pay for one paycheck ($)','grossAmount'))+
    (model.payType==='bonus'?check('Use supplemental flat withholding','flatBonus'):''):
    model.earnings.map(earningsRow).join('')+'<div class="row-actions">'+action('+ Add earnings','add-earning')+action('+ Add overtime','add-overtime')+'</div>';
  return base+fields(select('Pay frequency','frequency',frequencies),payDateField(model.payDate))+select('Work state or territory','workState',stateNames)+
    action('City and local taxes','city-tax')+
    advanced('Prior taxable wages this year','<p class="note">Enter wages already paid by this employer before this paycheck. These amounts determine wage caps.</p>',fields(field('Social Security wages ($)','ytd.ss'),field('Medicare wages ($)','ytd.medicare'),field('State taxable wages ($)','ytd.state'),field('Supplemental wages ($)','ytd.supplemental')));
}
function federalForm() {
  const f=model.federal, flat=model.mode==='gross'&&model.payType==='bonus'&&model.flatBonus, pr=model.workState==='PR'&&model.homeState==='PR';
  const exemptionFields=check('Exempt from Social Security','federal.exemptSS')+check('Exempt from Medicare','federal.exemptMedicare');
  if(pr) return '<p class="note">The Puerto Rico resident estimate assumes private-sector earnings from work in Puerto Rico. Territorial elections are under State and local taxes.</p>'+exemptionFields;
  if(flat) return '<p class="note">Supplemental flat withholding is selected in Pay details.</p>'+check('Exempt from federal income tax','federal.exemptFit')+exemptionFields;
  let elections='';
  if(!f.exemptFit) elections=select('Filing status','federal.status',f.legacy?legacy:modern)+(f.legacy?fields(field('Allowances','federal.allowances',{step:1}),field('Extra withholding / paycheck ($)','federal.extra')):
    check('Multiple jobs or working spouse','federal.multipleJobs')+
    fields(field('Dependent credit / year ($)','federal.dependentCredit'),field('Other income / year ($)','federal.otherIncome'),field('Deductions / year ($)','federal.deductions'),field('Extra withholding / paycheck ($)','federal.extra')));
  return '<p class="subheading">W-4 version</p>'+segment('W-4 version','federal.legacy',{false:'2020 or later',true:'2019 or earlier'})+elections+
    advanced('Exemptions and residency',check('Nonresident alien withholding adjustment applies','federal.nonresident'),check('Exempt from federal income tax','federal.exemptFit'),exemptionFields);
}
function cityHelp() {
  const code=model.workState;
  const city=model.state.city;
  if(city==='custom')return 'Use a local payroll rate, a fixed deduction or both. This replaces the city or pay-stub local amount. Enter any separate county or district tax only once.';
  const help={
    KY:'Use the work city and wages earned there. Covington and Florence use annualized regular pay with a wage cap. Check payroll for county and school taxes after any credits.',
    AL:'Count only wages earned inside city limits. Where a survey rate appears, confirm it with the municipality or enter the actual deduction.',
    MI:'Use your city withholding certificate. Choose your home city first if it taxes your income. For a nonresident, select your predominant work city.',
    MO:'Residents pay on all eligible wages. If you live outside city limits, enter only the share earned inside the city. St. Louis County and the city are separate.',
    OH:'Check your work address and home school district separately. Enter any additional resident withholding after credit for workplace tax.',
    PA:'Match each address to its municipality, county and school district. Use one worksite. For reduced rates, exemptions or multiple jobs, enter actual payroll deductions.',
    NY:'New York City taxes residents. Yonkers also withholds on qualifying nonresident wages.',
    WV:'Count only weeks subject to this city’s service fee on this check.',
    CO:'Use city earnings for the month. Mark the fee paid if payroll has already collected it.',
    OR:city==='Eugene'?'Assumes all pay is for work at an eligible Eugene business. Include both base and premium overtime pay.':'Check your worksite boundaries. Metro and county estimates assume equal deductions over a full year on the same local wages. For opt-ins, opt-outs, partial years or variable pay, enter actual withholding.',
    MD:'Choose your home jurisdiction. If your pay stub combines Maryland and local withholding, enter that total just once.',
    IN:'Your Indiana county tax is calculated separately. Avoid adding the county amount twice.',
  };
  const source=citySource(code,city);
  const note=help[code] || 'If your locality is missing, enter its payroll rate or the amount withheld on one check.';
  return esc(note)+(source?' <a href="'+esc(source[1])+'" target="_blank" rel="noopener">'+esc(source[0])+'</a>':'');
}

function locationForm() {
  const schema=fieldsForState(model.workState,Number(model.payDate.slice(0,4)),model.homeState,model);
  const guide = model.workState === model.homeState && model.payDate.startsWith('2026') && schema.some(s => s.key === 'manualState')
    ? withholdingGuides[model.workState] : null;
  const control = s => {
    const path = 'state.' + s.key;
    if (s.type === 'checkbox') return check(s.label,path,s.default);
    if (s.type === 'text') return '<label class="field"><span>'+esc(s.label)+'</span><input type="text" maxlength="60" autocomplete="off" data-path="'+path+'" value="'+esc(read(path))+'"></label>';
    if(s.type === 'select'){
      const paLocation = s.key==='paWork' || s.key==='paHome';
      const search = s.options.length > 100 ? '<label class="field"><span>Filter '+esc(s.label.toLowerCase())+' options</span><input type="search" placeholder="'+(paLocation?'Town, county or school district':'Type a name or code')+'" autocomplete="off" data-filter="'+path+'"></label>' : '';
      const selected = paLocation && read(path) && read(path)!=='same' && s.options.find(item=>item.value===read(path));
      return search+select(s.label, path, s.options, s.default)+(selected?'<p class="note">'+esc(selected.label)+'</p>':'');
    }
    return field(s.label, path, {fallback:s.default ?? 0, min:s.min ?? 0, max:s.max, step:s.step ?? '0.01'});
  };
  const inputs = schema.filter(s => !s.local && s.type !== 'checkbox').map(control);
  const elections = schema.filter(s => !s.local && s.type === 'checkbox').map(control);
  const local = schema.filter(s => s.local).map(control).join('');
  return select('Work state or territory','workState',stateNames)+check('I live in another state or territory','differentHome')+(model.differentHome?select('Home state or territory','homeState',stateNames):'')+
    '<section class="city-tax" id="city-tax" aria-label="City and local taxes">'+local+'<p class="note">'+cityHelp()+'</p></section>'+
    (inputs.length ? fields(...inputs) : '')+
    (elections.length ? '<div class="check-list">'+elections.join('')+'</div>' : '')+'<p class="note" data-region-note></p>'+
    (guide ? '<p class="note"><a href="'+esc(guide)+'" target="_blank" rel="noopener">'+esc(stateNames[model.workState])+' withholding instructions</a></p>' : '');
}
function benefitsForm() {
  const entries=model.benefits.flatMap((b,i)=>{
    if(health[b.type]) return [];
    const path='benefits.'+i+'.';
    return '<div class="repeat-row"><div class="row-title"><h3 class="subheading">Retirement contribution</h3>'+action('Remove','remove-benefit-'+i)+'</div>'+select('Plan',path+'type',retirement)+
      segment('Contribution basis',path+'method',{percent:'Percent',dollars:'Dollars'})+field(b.method==='percent'?'Contribution per paycheck (%)':'Contribution per paycheck ($)',path+'amount',b.method==='percent'?{max:100}:{})+
      '<p class="note" data-benefit-amount="'+i+'"></p>'+'</div>';
  }).join('');
  const welfare=model.benefits.flatMap((b,i)=>health[b.type]?[field(health[b.type]+' / paycheck ($)','benefits.'+i+'.amount')]:[]).join('');
  return entries+action('+ Add retirement contribution','add-benefit')+advanced('Health and insurance','<div class="fields">'+welfare+'</div>')+'<p class="note">Use the amount deducted from this paycheck. Contribution limits and eligibility depend on your plan.</p>';
}
const forms={pay:payForm,federal:federalForm,location:locationForm,benefits:benefitsForm};
function renderForms() {
  const current=summaries();
  $('editor').innerHTML=Object.entries(names).map(([id,title])=>'<section class="form-section" data-open="'+(active===id)+'"><button type="button" id="toggle-'+id+'" class="section-toggle" data-open-section="'+id+'" aria-expanded="'+(active===id)+'" aria-controls="panel-'+id+'"><span class="section-icon">'+icon(id)+'</span><span class="section-heading"><strong>'+title+'</strong><small data-summary="'+id+'">'+esc(current[id])+'</small></span><span class="chevron">'+icon('arrow')+'</span></button><div id="panel-'+id+'" class="section-body"'+(active===id?'':' hidden')+'>'+(active===id?forms[id]():'')+'</div></section>').join('');
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===model.mode));
}
function rows(lines,negative=false,kind='') {
  return lines.map(x=>'<div class="'+kind+'"><dt>'+esc(x.label)+'</dt><dd>'+(negative&&x.amount>0?'−':'')+dollars(x.amount)+'</dd></div>').join('');
}
function sourceDetails(r) {
  const year=model.payDate.slice(0,4);
  const url=id=>'https://www.irs.gov/pub/irs-prior/'+id+'--'+year+'.pdf';
  const list=[{label:'IRS federal withholding tables',url:url('p15t')},{label:'IRS employer tax guide',url:url('p15')},{label:'IRS benefit rules',url:url('p15b')},...(r.region?.sources||[])];
  return '<details class="sources"><summary>Assumptions and tax sources</summary><p>Pay date '+esc(model.payDate)+'. Prior wages default to zero. Estimates use the elections entered and employee deductions only.</p><ul>'+list.map(s=>'<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.label)+'</a></li>').join('')+'</ul></details>';
}
let pinnedPaycheck = null;
let currentPaycheck = null;

function comparisonPanel() {
  if (!pinnedPaycheck) {
    return currentPaycheck ? '<button class="line-button compare-action" type="button" data-compare>Compare paychecks</button>' : '';
  }
  const context = check => [frequencies[check.frequency], check.date,
    check.home === check.work ? check.work : 'Work '+check.work+' / home '+check.home,
    check.city, check.partial ? 'Partial estimate' : ''].filter(Boolean).map(esc).join(' · ');
  const clear = '<button class="line-button" type="button" data-compare>End comparison</button>';
  const change = currentPaycheck && changePerCheck(pinnedPaycheck, currentPaycheck);
  let headline = 'Correct the current inputs to continue comparing.';
  if (currentPaycheck && change === null) headline = 'These checks cover different pay periods.';
  else if (currentPaycheck && change === 0) headline = 'Same estimated take-home per check.';
  else if (currentPaycheck) headline = dollars(Math.abs(change))+(change > 0 ? ' more' : ' less')+' take-home per check.';
  const rows = [['Gross pay','gross'],['Taxes','taxes'],['Benefits','benefits'],['Take-home','net']];
  return `<section class="pay-comparison" aria-labelledby="comparison-title">
    <h3 id="comparison-title">Paycheck comparison</h3><p class="comparison-change">${headline}</p>
    <table><caption class="sr-only">Amounts for one paycheck</caption><thead><tr><td></td>
    <th scope="col">Pinned <small>${context(pinnedPaycheck)}</small></th>
    <th scope="col">Current <small>${currentPaycheck ? context(currentPaycheck) : 'Check inputs'}</small></th></tr></thead>
    <tbody>${rows.map(([label,key]) => '<tr><th scope="row">'+label+'</th><td>'+dollars(pinnedPaycheck[key])+'</td><td>'+(currentPaycheck ? dollars(currentPaycheck[key]) : '—')+'</td></tr>').join('')}</tbody></table>
    <p class="note">Edit pay, withholding or benefits to update the current column. The pinned check stays here until you end the comparison or leave this page.</p><div class="comparison-actions"><a href="#editor">Edit current paycheck</a>${clear}</div></section>`;
}

let lastAnnouncement='';
function result(edited = false) {
  let amount='',caption='',content='',regionNotice='';
  currentPaycheck = null;
  const previousSources=$('result').querySelector('.sources')?.open;
  const invalid=$('editor').querySelector('input:invalid');
  try {
    if(invalid?.id==='pay-date-entry') throw new Error('Enter a pay date in 2025 or 2026 as MM/DD/YYYY.');
    if(invalid) throw new Error('Check '+(invalid.labels?.[0]?.textContent.trim() || 'the input')+' in the open section.');
    const input=model.mode==='gross'?{...model,earnings:[{type:'salary',method:model.grossBasis,amount:model.grossAmount}]}:model;
    const r=calculate(input);
    regionNotice = r.region?.notice || '';
    const partial=r.region?.coverage!=='complete'||r.partial;
    const title=partial?'Partial take-home estimate':'Estimated take-home';
    amount=dollars(r.net);
    caption='per paycheck · '+frequencies[model.frequency].toLowerCase();
    const periods=periodsByFrequency[model.frequency];
    const salary=input.earnings.length===1 && input.earnings[0].type==='salary' ? input.earnings[0] : null;
    let basis='';
    if (salary && !(model.mode==='gross' && model.payType==='bonus')) {
      basis=salary.method==='annual'
        ? dollars(Number(salary.amount))+' annual gross ÷ '+periods+' paychecks = '+dollars(r.gross)+' gross per check'
        : dollars(r.gross)+' gross per check × '+periods+' paychecks = '+dollars(r.gross*periods)+' annual gross';
    }
    const notes=[...new Set([r.region?.notice,...(r.notices||[])].filter(Boolean))];
    const ratio=r.gross>0?Math.min(100,Math.max(0,r.net/r.gross*100)):0;
    let delta='';
    if(r.benefitTotal>0) {
      const baseline=calculate({...input,benefits:[]});
      const difference=baseline.net-r.net;
      delta=difference>=0?'Down '+dollars(difference)+' with '+(r.benefits.filter(x=>x.amount).length===1?'this deduction':'these deductions'):'';
    }
    currentPaycheck = paycheckSnapshot(r, input);
    content='<h2>'+title+'</h2><p class="amount">'+amount+'</p><p class="period">'+caption+'</p><p class="delta">'+esc(delta)+'</p>'+(basis?'<p class="basis-note">'+esc(basis)+'</p>':'')+comparisonPanel()+'<div class="allocation" aria-hidden="true"><i style="width:'+ratio+'%"></i></div>'+
      '<dl class="ledger">'+(r.earnings.length>1?rows(r.earnings):'')+rows([{label:'Gross this paycheck',amount:r.gross}],false,'subtotal')+rows(r.taxes,true)+
      (r.benefitTotal?rows(r.benefits.filter(x=>x.amount>0),true):rows([{label:'Benefits',amount:0}]))+'</dl>'+
      (notes.length?'<div class="coverage-note">'+notes.map(s=>'<p>'+esc(s)+'</p>').join('')+'</div>':'')+sourceDetails(r);
    const note=document.querySelector('[data-region-note]'); if(note) note.textContent=r.region?.notice||'This estimate includes the verified rules for the selected location.';
    document.querySelectorAll('[data-benefit-amount]').forEach(el=>{const b=model.benefits[Number(el.dataset.benefitAmount)];el.textContent=dollars(b.method==='percent'?r.gross*Number(b.amount)/100:Number(b.amount))+' requested per paycheck';});
    if (edited) recordEstimate();
    caption='Net per paycheck'+(partial?' · Partial':'');
  } catch(e) {
    currentPaycheck = null;
    amount='—';caption='Estimate';
    content='<h2>Paycheck estimate</h2><p class="amount">—</p><div class="coverage-note">'+esc(e.message)+'</div>'+comparisonPanel();
    const note=document.querySelector('[data-region-note]');if(note)note.textContent=e.message;
  }
  const stateNote = document.querySelector('.state-note');
  if (stateNote) {
    if (stateNote.hasAttribute('data-live-coverage')) stateNote.textContent = regionNotice;
    stateNote.hidden = model.workState !== landingState || model.differentHome || !stateNote.textContent.trim();
  }
  $('result').innerHTML='<div class="result-inner">'+content+'</div>';
  const sources=$('result').querySelector('.sources');if(sources&&previousSources)sources.open=true;
  const sticky=$('mobile-total');sticky.hidden=false;
  const mobileChange = pinnedPaycheck && currentPaycheck ? changePerCheck(pinnedPaycheck,currentPaycheck) : null;
  let changeLabel = '';
  if (mobileChange !== null) changeLabel = mobileChange === 0 ? 'Same as pinned' : dollars(Math.abs(mobileChange))+(mobileChange > 0 ? ' above pinned' : ' below pinned');
  if (changeLabel && pinnedPaycheck.partial && !currentPaycheck.partial) changeLabel += ' · Pinned estimate partial';
  sticky.innerHTML='<span>'+esc(caption)+(changeLabel ? ' <small>'+esc(changeLabel)+'</small>' : '')+'</span><strong>'+amount+'</strong><span aria-hidden="true">↑</span>';
  sticky.setAttribute('aria-label','View paycheck breakdown, '+caption+' '+amount+' '+changeLabel);
  const summary=summaries();document.querySelectorAll('[data-summary]').forEach(el=>el.textContent=summary[el.dataset.summary]);
  clearTimeout(updatedTimer);
  updatedTimer=setTimeout(()=>{const text=caption+' '+amount;if(text!==lastAnnouncement){$('announcement').textContent=text;lastAnnouncement=text;}},500);
}
function repaint(edited = false) {
  renderForms();
  result(edited);
}
function edit(path,value) {
  if (path==='state.paWork' || path==='payType') {
    delete model.state.paServices;
    if (model.state.city === 'paRegister') delete model.state.servicesTax;
  }
  if(path==='state.city' && value!==model.state.city) {
    const localKeys = fieldsForState(model.workState, electionYear, model.homeState, model).filter(field => field.local);
    for (const {key} of localKeys) delete model.state[key];
    delete model.state.locality;
    delete model.state.localChoice;
    delete model.state.otherCity;
    delete model.state.cityShare;
    delete model.state.oldWeeks;
  }
  if(path==='workState'){
    model.state={};
    if(!model.differentHome)model.homeState=value;
  }
  if(path==='homeState') model.state={};
  if(path==='differentHome') { model.state={};model.homeState=value?(model.workState==='WA'?'OR':'WA'):model.workState; }
  if(path==='federal.legacy'){
    if(value&&model.federal.status==='head'||!value&&model.federal.status==='marriedHigher')model.federal.status='single';
  }
  if(path==='payType'&&value==='bonus') model.grossBasis='period';
  if(path.endsWith('.type')&&path.startsWith('earnings.')) {
    const row=read(path.slice(0,-5));if(row.type!==value){row.amount=0;row.hours=0;}
  }
  assign(path,value);
}
const filterOptions = new WeakMap();
$('editor').addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset.filter){
    const picker=$('editor').querySelector('select[data-path="'+el.dataset.filter+'"]');
    const query=el.value.trim().toLowerCase();
    const value=picker.value;
    const options=filterOptions.get(picker) ?? Array.from(picker.options);
    filterOptions.set(picker,options);
    picker.replaceChildren(...options.filter(option=>option.value===value || option.textContent.toLowerCase().includes(query) || (!el.dataset.filter.startsWith('state.pa') && option.value.includes(query))));
    picker.value=value;
    return;
  }
  if(el.dataset.path==='state.cityName'){edit(el.dataset.path,el.value);result(true);}
  if(el.matches('input[type=number][data-path]')){edit(el.dataset.path,el.value===''?0:el.valueAsNumber);result(true);}
});
bindFormChanges($('editor'), (path, value, el) => {
  edit(path, value);
  const openDetails=el.closest('details')?.querySelector('summary')?.textContent;
  repaint(true);
  if(openDetails)for(const d of $('editor').querySelectorAll('details'))if(d.querySelector('summary').textContent===openDetails)d.open=true;
});
document.querySelector('main').addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  const {openSection,mode,set,value,action:act}=button.dataset;
  if(act==='city-tax'){
    active='location';
    repaint();
    $('city-tax').scrollIntoView({block:'center'});
    $('city-tax').querySelector('select').focus({preventScroll:true});
    return;
  }
  if(button.hasAttribute('data-example')){
    Object.assign(model, structuredClone(original));
    if(button.dataset.example==='state-wage'){
      model.grossAmount=Number(document.body.dataset.exampleGross);
      model.payDate=document.body.dataset.exampleDate;
    } else model.payDate='2026-12-07';
    electionYear=model.payDate.slice(0,4);
    active='pay';
    repaint();
    $('editor').scrollIntoView({block:'start'});
    $('toggle-pay').focus({preventScroll:true});
    return;
  }
  if(button.hasAttribute('data-compare')){
    pinnedPaycheck = pinnedPaycheck ? null : currentPaycheck;
    result();
    ($('result').querySelector('[data-compare]') || $('result')).focus({preventScroll:true});
    return;
  }
  if(button.hasAttribute('data-state-inputs')){
    active='location';
    repaint();
    ($('editor').querySelector('[data-path="state.manualState"]') || $('toggle-location')).focus();
    return;
  }
  if(openSection){active=active===openSection?'':openSection;repaint();$('toggle-'+openSection).focus({preventScroll:true});return;}
  if(mode){model.mode=mode;active='pay';repaint();return;}
  if(set){edit(set,value==='true'?true:value==='false'?false:value);repaint(true);document.querySelector('[data-set="'+set+'"][aria-pressed=true]')?.focus({preventScroll:true});return;}
  if(!act)return;
  let focus='';
  if(act==='add-earning'||act==='add-overtime'){
    const overtime=act==='add-overtime';
    model.earnings.push({type:overtime?'overtime':'hourly',method:'period',hours:0,amount:overtime&&model.earnings[0].type==='hourly'?model.earnings[0].amount:0});
    focus='[data-path="earnings.'+(model.earnings.length-1)+'.type"]';
  } else if(act.startsWith('remove-earning-')){model.earnings.splice(Number(act.split('-').pop()),1);focus='[data-action="add-earning"]';}
  else if(act==='add-benefit'){model.benefits.push(newRetirement());focus='[data-path="benefits.'+(model.benefits.length-1)+'.type"]';}
  else if(act.startsWith('remove-benefit-')){model.benefits.splice(Number(act.split('-').pop()),1);focus='[data-action="add-benefit"]';}
  repaint();if(focus)document.querySelector(focus)?.focus({preventScroll:true});
});
let electionYear = model.payDate.slice(0,4);
installPayCalendar($('editor'), value => {
  if (value && value.slice(0,4) !== electionYear) {
    model.state = {};
    electionYear = value.slice(0,4);
  }
  model.payDate = value;
  result(Boolean(value));
});
$('mobile-total').addEventListener('click',()=>{$('result').scrollIntoView({block:'start'});$('result').focus({preventScroll:true});});
repaint();
if (location.hash === '#city-tax') $('city-tax').scrollIntoView({block:'center'});
if (location.hash === '#state-wage') $('editor').scrollIntoView({block:'start'});
