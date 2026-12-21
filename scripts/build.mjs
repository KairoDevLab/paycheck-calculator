import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { calculate } from '../dist/engine.mjs';
import { fieldsForState, jurisdictions } from '../dist/jurisdictions.mjs';
import { cityNames } from '../dist/city-taxes.mjs';
import weeklyWages from '../content/weekly-wages-2026-q2.json' with { type: 'json' };
import { withholdingGuides } from '../dist/state-withholding-links.mjs';

const origin = 'https://paycheck.kairodevlab.com';
const wageSource = 'https://www.bls.gov/news.release/archives/cewqtr_12022026.htm';
const states = jurisdictions.filter(({code}) => code !== 'DC' && code !== 'PR');
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const money = value => value.toLocaleString('en-US', {style:'currency', currency:'USD'});
const link = (url, label) => `<a href="${escape(url)}">${escape(label)}</a>`;
const read = file => readFile(new URL('../'+file, import.meta.url), 'utf8');
const output = new URL('../dist/', import.meta.url);
const calculator = await read('templates/calculator.html');
const guidePage = await read('templates/guide.html');
const homeGuide = await read('content/home.html');
const washingtonGuide = await read('content/washington.html');

function render(template, parts) {
  return template.replace(/{{(\w+)}}/g, (_, key) => {
    if (!Object.hasOwn(parts, key)) throw Error('Missing template value: '+key);
    return parts[key];
  });
}

function pageMetadata(path, title, description, schema) {
  const url = origin + path;
  const image = origin + '/assets/paycheck-preview.jpg';
  const alt = 'Kairo Dev Lab Paycheck Calculator. A graphite calculator rests on two pay slips.';
  return [
    ...(schema ? ['<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org', ...schema}).replaceAll('<','\\u003c')+'</script>'] : []),
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${url}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Kairo Dev Lab">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${escape(title)}">`,
    `<meta property="og:description" content="${escape(description)}">`,
    `<meta property="og:image" content="${image}">`,
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="600">',
    `<meta property="og:image:alt" content="${alt}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@KairoDevLab">',
    `<meta name="twitter:title" content="${escape(title)}">`,
    `<meta name="twitter:description" content="${escape(description)}">`,
    `<meta name="twitter:image" content="${image}">`,
    `<meta name="twitter:image:alt" content="${alt}">`,
  ].join('\n  ');
}

const paths = new Set();
async function page(path, template, {title, description, schema, ...parts}) {
  if (paths.has(path)) throw Error('Duplicate route: '+path);
  paths.add(path);
  const dir = new URL('.'+path, output);
  await mkdir(dir, {recursive:true});
  await writeFile(new URL('index.html', dir), render(template, {...parts, metadata:pageMetadata(path,title,description,schema)}));
}

await page('/', calculator, {
  heading:'Paycheck calculator', title:'Paycheck Calculator for Salary & Hourly Take-Home Pay | Kairo Dev Lab',
  description:'Estimate take-home pay from salary, hourly wages, overtime or a bonus. Compare paychecks with city taxes, state withholding, W-4 changes and benefits.',
  schema:{'@type':'WebSite', name:'Kairo Dev Lab', alternateName:'Kairo Dev Lab Paycheck Calculator', url:origin+'/'},
  attributes:'', guide:homeGuide, stateIntro:'<nav class="state-nav" aria-label="State calculators">'+link('/states/','Find your state paycheck calculator')+'</nav>',
});

const withholdingArticles = {
  IN: 'indiana', KY: 'kentucky', MI: 'michigan', NC: 'north-carolina',
  MA:'massachusetts', MO:'missouri', WI:'wisconsin', OH:'ohio', MD:'maryland', PA:'pennsylvania',
};
const descriptions = {
  PA:'Calculate Pennsylvania take-home pay by municipality and school district. Compare local earned income tax, services tax and Philadelphia Wage Tax.',
  MO:'Calculate Missouri take-home pay with your MO W-4. Compare Kansas City and St. Louis earnings tax for residents and commuters.',
  MA:'Estimate Massachusetts income tax and paid leave contributions per paycheck. Adjust M-4 exemptions, prior FICA deductions and employee premiums.',
  WI:'Estimate Wisconsin take-home pay using WT-4 exemptions, filing status and the W-166 withholding formula. See weekly and biweekly examples.',
  OH:'Estimate Ohio paycheck withholding by pay date. Choose your work municipality, home school district and IT 4 exemptions.',
  MD:'Estimate Maryland take-home pay with MW507 exemptions, Baltimore City or county income tax, and a separate breakdown of state and local withholding.',
  MI:'Compare Michigan take-home pay across all 24 income-tax cities. Adjust MI-W4 exemptions, home and work cities, and the share earned in a city.',
};
const directoryGroups = {automatic:[], manual:[]};
for (const {code,name} of states) {
  const weekly = weeklyWages[name];
  if (!Number.isInteger(weekly) || weekly <= 0) throw Error('Missing BLS wage for '+name);
  const gross = 2 * weekly;
  const exampleDate = '2026-06-26';
  const result = calculate({mode:'gross', frequency:'biweekly', workState:code, homeState:code, payDate:exampleDate,
    earnings:[{type:'salary',method:'period',amount:gross}], federal:{status:'single'}});
  const manual = result.region.coverage === 'unavailable';
  if (manual && !withholdingGuides[code]) throw Error('Missing withholding guide for '+code);
  const path = code === 'WA' ? '/washington-paycheck-deductions/' : '/states/'+name.toLowerCase().replaceAll(' ','-')+'/';
  const heading = name+' paycheck calculator';
  const places = cityNames(code);
  const placeSearch = places.length ? ' data-places="'+escape(places.join('|'))+'"' : '';
  const cityLink = ' '+link(path+'#city-tax',places.length ? 'City taxes' : 'Enter local tax');
  directoryGroups[manual ? 'manual' : 'automatic'].push('<li data-state-code="'+code+'"'+placeSearch+'>'+link(path,name)+cityLink+'</li>');

  const firstElection = fieldsForState(code, 2026).find(field => !field.local);
  const note = manual
    ? 'Federal taxes are calculated automatically. Enter '+name+' withholding, local taxes and employee insurance from one pay stub.'
    : result.region.notice || (firstElection ? 'In State and local taxes, review “'+firstElection.label+'” against your payroll elections.' : '');
  const stateSources = manual ? [link(withholdingGuides[code],name+' withholding guidance')] :
    result.region.sources.map(({url,label}) => link(url,label));
  const rows = [
    ['Gross pay for two weeks',gross], ...result.taxes.map(({label,amount}) => [label,-amount]),
    [manual ? 'Pay before state and local deductions' : result.partial ? 'Take-home before missing deductions' : 'Estimated take-home',result.net],
  ];
  const table = rows.map(([label,amount]) => `<tr><th scope="row">${escape(label)}</th><td>${money(amount)}</td></tr>`).join('\n');
  const guide = `<article class="pay-guide glass state-guide">
      <h2>A biweekly paycheck in ${name}</h2>
      <p>At the statewide average weekly wage of ${money(weekly)}, two weeks of gross pay come to ${money(gross)}. This example uses the average for covered jobs in April–June 2026. ${link(wageSource,'BLS state wage data, Table 3')}</p>
      <table><caption>${name} paycheck for June 26, 2026</caption><thead><tr><th scope="col">Pay-stub line</th><th scope="col">Amount</th></tr></thead><tbody>${table}</tbody></table>
      <p>${manual ? 'The example excludes state withholding, local taxes and state insurance. Enter the amounts for one check to include them. ' : escape(result.region.notice)+' '}Assumes you live and work in ${name}, file a current W-4 as single, use the default state elections and have no benefits, extra withholding or prior taxable wages.</p>
      <p class="guide-actions"><button class="line-button" type="button" data-example="state-wage">Load this example in the calculator</button></p>
${withholdingArticles[code] ? await read('content/'+withholdingArticles[code]+'-withholding.html') : ''}      <h3>${name} withholding sources</h3>
      <ul>${stateSources.map(item => '<li>'+item+'</li>').join('')}<li>${link('https://www.irs.gov/forms-pubs/about-publication-15-t','IRS federal withholding methods')}</li></ul>
      <nav class="guide-links" aria-label="Related calculators and guides">${link('/states/','All state paycheck calculators')} ${link('/biweekly-vs-semimonthly-pay/','Biweekly vs. semimonthly pay')}</nav>
    </article>`;
  const description = manual
    ? `Estimate a ${name} salary or hourly paycheck with federal taxes and benefits. Enter state and local deductions from your pay stub and compare a worked example.`
    : `Calculate take-home pay for a ${name} salary or hourly paycheck. See employee deductions and a worked biweekly example with official withholding sources.`;
  await page(path, calculator, {
    heading, title:name+' Paycheck Calculator for Salary & Hourly Pay | Kairo Dev Lab', description:descriptions[code] ?? description,
    schema:{'@type':'BreadcrumbList', itemListElement:[
      {'@type':'ListItem',position:1,name:'Paycheck calculator',item:origin+'/'},
      {'@type':'ListItem',position:2,name:'All states',item:origin+'/states/'},
      {'@type':'ListItem',position:3,name,item:origin+path},
    ]},
    attributes:` data-work-state="${code}" data-example-gross="${gross}" data-example-date="${exampleDate}"`,
    stateIntro:`<nav class="state-nav" aria-label="Calculator navigation">${link('/','Paycheck calculator')} <span aria-hidden="true">/</span> ${link('/states/','All states')} <span aria-hidden="true">/</span> <span aria-current="page">${escape(name)}</span></nav>
    <p class="state-note glass"${!manual && result.region.notice ? ' data-live-coverage' : ''}>${escape(note)}${manual ? ' <button class="line-button" type="button" data-state-inputs>Enter pay-stub deductions</button>' : ''}</p>`,
    guide:code === 'WA' ? washingtonGuide+guide : guide,
  });
}

const group = (title,description,items) => `<section data-state-group><h2>${title}</h2><p>${description}</p><ul class="state-list">${items.join('\n')}</ul></section>`;
await page('/states/', guidePage, {
  title:'Paycheck Calculators by State | Kairo Dev Lab',
  description:'Choose from all 50 state paycheck calculators. See which states calculate withholding automatically and where to enter deductions from your pay stub.',
  guide:`<article class="pay-guide glass">
  <h1>Paycheck calculators by state</h1>
  <p>Choose the state where you work to estimate one salary or hourly paycheck. Each calculator starts with the same home and work state. You can change your residence in State and local taxes.</p>
  <div data-state-search hidden><label class="field"><span>Find a state or supported city</span><input type="search" placeholder="Try Detroit, Kansas City or OH" autocomplete="off"></label><p role="status" aria-live="polite"></p></div>
  <h2>Which location affects my check?</h2>
  <p>Ohio uses a work municipality and a home school district. Michigan can withhold for two cities on one check. Maryland uses your county of residence or Baltimore City. Select <strong>City taxes</strong> below to open local elections. For an unlisted city, open its state and enter the rate or flat amount from payroll.</p>
  ${group('States with automatic rules','For 2026 paychecks. Some localities, insurance elections and cross-state situations need additional information.',directoryGroups.automatic)}
  ${group('States with pay-stub inputs','Enter state withholding and employee insurance from one pay stub. Use the available city rules or enter a local deduction once.',directoryGroups.manual)}
</article><script type="module" src="/state-search.mjs"></script>`});
await page('/biweekly-vs-semimonthly-pay/', guidePage, {
  title:'Biweekly vs. Semimonthly Pay Calculator | Kairo Dev Lab',
  description:'Enter your annual salary to compare gross pay per check and per month on biweekly and semimonthly schedules. See how a three-paycheck month affects your budget.',
  guide:(await read('content/biweekly-vs-semimonthly.html')).trimEnd(),
});
await writeFile(new URL('sitemap.xml',output), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
  [...paths].sort().map(path => '  <url><loc>'+origin+path+'</loc></url>').join('\n')+'\n</urlset>\n');
