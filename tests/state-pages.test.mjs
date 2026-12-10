import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { calculate } from '../dist/engine.mjs';
import { jurisdictions } from '../dist/jurisdictions.mjs';

const origin = 'https://paycheck.kairodevlab.com';
const read = path => readFile(new URL('../dist'+path,import.meta.url),'utf8');

test('every shareable URL serves a large image card with its own title and description in static HTML', async () => {
  const sitemap = await read('/sitemap.xml');
  const image = origin + '/assets/paycheck-preview.jpg';
  const bytes = await readFile(new URL('../dist/assets/paycheck-preview.jpg',import.meta.url));
  assert.equal(bytes.readUInt16BE(0),0xffd8);
  for (const [,url] of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) {
    const head = (await read(new URL(url).pathname+'index.html')).split('</head>')[0];
    const title = head.match(/<title>(.*?)<\/title>/)[1];
    const description = head.match(/<meta name="description" content="([^"]+)">/)[1];
    for (const [key,value] of Object.entries({'og:title':title, 'og:description':description, 'og:url':url, 'og:image':image,
      'twitter:title':title, 'twitter:description':description, 'twitter:image':image, 'twitter:card':'summary_large_image'})) {
      const attr = key.startsWith('og:') ? 'property' : 'name';
      assert.ok(head.includes(`<meta ${attr}="${key}" content="${value}">`),url+' '+key);
    }
  }
});

test('every state has a working calculator entry point, a reproducible example and a discoverable canonical URL', async () => {
  const states = jurisdictions.filter(({code}) => !['DC','PR'].includes(code));
  const directory = await read('/states/index.html');
  const sitemap = await read('/sitemap.xml');
  assert.equal(states.length,50);
  assert.equal(new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>match[1])).size,53);
  for (const {name,code} of states) {
    const path = code === 'WA' ? '/washington-paycheck-deductions/' : '/states/'+name.toLowerCase().replaceAll(' ','-')+'/';
    const html = await read(path+'index.html');
    assert.ok(directory.includes(`href="${path}">${name}</a>`));
    assert.ok(sitemap.includes(`<loc>${origin}${path}</loc>`));
    assert.ok(html.includes(`rel="canonical" href="${origin}${path}"`));
    assert.ok(html.includes(`<h1>${name} paycheck calculator</h1>`));
    assert.ok(html.includes('src="/app.mjs"'));
    assert.ok(html.includes(`data-work-state="${code}"`));
    const gross = Number(html.match(/data-example-gross="(\d+)"/)[1]);
    const payDate = html.match(/data-example-date="([\d-]+)"/)[1];
    const example = calculate({frequency:'biweekly',payDate,workState:code,homeState:code,earnings:[{type:'salary', method:'period',amount:gross}]});
    const net = example.net.toLocaleString('en-US',{style:'currency',currency:'USD'});
    assert.ok(html.includes(`<td>${net}</td>`),name);
    assert.equal(html.includes('data-state-inputs'), example.region.coverage === 'unavailable',name);
    assert.ok(!html.includes('{{'));
  }
});

test('all sitemap pages publish the branded square PNG and the root ICO contains the same image', async () => {
  const png = await readFile(new URL('../dist/favicon.png', import.meta.url));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 96);
  assert.equal(png.readUInt32BE(20), 96);
  const ico = await readFile(new URL('../dist/favicon.ico', import.meta.url));
  assert.equal(ico.readUInt16LE(2), 1);
  assert.deepEqual(ico.subarray(ico.readUInt32LE(18)), png);
  for (const [,url] of (await read('/sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)) {
    const html = await read(new URL(url).pathname+'index.html');
    assert.match(html.split('</head>')[0], /<link rel="icon" type="image\/png" sizes="96x96" href="\/favicon.png">/);
  }
});

test('Google can read the site name and each state breadcrumb directly from the published HTML', async () => {
  const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  const home = schema(await read('/index.html'));
  assert.equal(home['@type'], 'WebSite');
  assert.equal(home.name, 'Kairo Dev Lab');
  assert.equal(home.url, origin+'/');
  for (const {name,code} of jurisdictions.filter(({code}) => !['PR','DC'].includes(code))) {
    const path = code === 'WA' ? '/washington-paycheck-deductions/' : '/states/'+name.toLowerCase().replaceAll(' ','-')+'/';
    const html = await read(path+'index.html');
    const trail = schema(html);
    assert.equal(trail['@type'], 'BreadcrumbList');
    assert.deepEqual(trail.itemListElement.map(i => [i.position, i.item]), [[1,origin+'/'],[2,origin+'/states/'],[3,origin+path]]);
    assert.equal(trail.itemListElement[2].name, name);
    assert.ok(html.includes('<span aria-current="page">'+name+'</span>'));
    const {region} = calculate({frequency:'weekly', payDate:'2026-01-15', workState:code, homeState:code, earnings:[]});
    if (region.coverage === 'unavailable') {
      assert.equal(region.sources[0].label, name+' withholding guidance');
      assert.ok(html.includes(region.sources[0].url));
    }
  }
});
