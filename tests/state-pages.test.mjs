import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { calculate } from '../dist/engine.mjs';
import { jurisdictions } from '../dist/jurisdictions.mjs';

const origin = 'https://paycheck.kairodevlab.com';
const read = path => readFile(new URL('../dist'+path,import.meta.url),'utf8');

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
