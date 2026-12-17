// Optional UI regression check. See README for setup and arguments.
const { chromium } = require('playwright-core');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { createHash } = require('node:crypto');
const { createServer } = require('node:http');
const assert = require('node:assert/strict');

const reference = [...readFileSync(process.argv[2],'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
const seen = new Set();
const sizes = [[320,568],[375,667],[390,844],[430,932],[1280,900]];
const digest = data => createHash('sha256').update(data).digest('hex');
const files = process.argv.slice(2);
assert(files.length >= 2, 'Pass a baseline HTML path followed by one or more candidate paths');
const server = createServer((req,res) => {
  const types = {html:'text/html', css:'text/css', js:'text/javascript'};
  if (!/^\/(index\.html|style\.css|game\.js|ui\.js|assets\.js)$/.test(req.url)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Content-Type',types[req.url.split('.').pop()]+'; charset=utf-8');
  res.end(readFileSync(resolve('src',req.url.slice(1))));
});

function controlTime() {
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [1797465600000])); }
    static now() { return 1797465600000; }
  };
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => {window.csv = text;}}});
  let now = 1000, id = 0;
  const callbacks = new Map();
  performance.now = () => now;
  window.requestAnimationFrame = fn => { callbacks.set(++id,fn); return id; };
  window.cancelAnimationFrame = key => callbacks.delete(key);
  window.tick = ms => {
    now += ms;
    for (const key of [...callbacks.keys()]) {
      const fn = callbacks.get(key);
      callbacks.delete(key);
      if (fn) fn(now);
    }
  };
  const later = window.setTimeout;
  window.setTimeout = (fn,ms,...args) => later(fn,ms === 200 ? 0 : ms,...args);
}

async function exercise(browser,file,width,height) {
  const page = await browser.newPage({viewport:{width,height},timezoneId:'Asia/Tokyo'});
  const errors = [], trace = {};
  page.on('pageerror',e => errors.push(e.message));
  page.on('console',msg => {if (msg.type()==='error' && !msg.text().includes('404')) errors.push(msg.text());});
  await page.addInitScript(controlTime);
  const url = resolve(file)===resolve('src/index.html') ?
    'http://127.0.0.1:'+server.address().port+'/index.html' : pathToFileURL(resolve(file)).href;
  await page.goto(url);
  await page.addStyleTag({content:'* {transition:none !important}'});
  await page.waitForFunction(() => document.querySelectorAll('#choices button').length===3 || !document.querySelector('#error').hidden,null,{polling:50});
  assert.equal(await page.textContent('#error'),'');
  const click = (s,i=0) => page.evaluate(([s,i]) => {
    const b=document.querySelectorAll(s)[i];
    if (!b || b.disabled) throw new Error('Unavailable control '+s+' '+i);
    b.click();
  },[s,i]);
  const tick = ms => page.evaluate(ms => window.tick(ms),ms);
  const shot = async name => {
    await tick(0);
    await tick(0);
    if (file==='index.html' && ['start','paused-hp','end0','end5','best','graph','guide','saved'].includes(name)) {
      const diffs = await page.evaluate(css => {
        const original=document.createElement('style');original.textContent=css;
        const elems=[...document.body.querySelectorAll('*')].filter(e=>e.getClientRects().length && !['SCRIPT','path','line','text','circle'].includes(e.tagName));
        const props='display position top left right bottom z-index order width height min-width max-width min-height max-height box-sizing padding-top padding-right padding-left padding-bottom margin-top margin-bottom margin-left margin-right border-top-width border-bottom-width border-top-style border-top-color border-top-left-radius background-color color font-weight font-size font-family text-align white-space overflow-x overflow-y pointer-events grid-template-columns grid-template-rows align-items justify-content flex-direction row-gap column-gap opacity transform line-height letter-spacing box-shadow'.split(' ');
        const collect=()=>elems.map(e=>{const st=getComputedStyle(e);return props.map(p=>st.getPropertyValue(p));});
        const sheet=document.styleSheets[0];
        const now=collect();sheet.disabled=true;document.head.prepend(original);
        const old=collect();original.remove();sheet.disabled=false;
        const diffs=[];
        for (const [i,e] of elems.entries()) for (const [j,p] of props.entries()) if(now[i][j]!==old[i][j]) diffs.push((e.id||e.className||e.tagName)+' '+p+' '+old[i][j]+' -> '+now[i][j]);
        return diffs;
      },reference);
      for(const x of diffs) if(!seen.has(x)) {seen.add(x);console.log('CSS',width,name,x);}
    }
    trace[name] = digest(await page.screenshot({animations:'disabled',caret:'hide',timeout:5000}));
  };
  await shot('start');
  await click('#spec-open');
  await click('.spec-tab',1);
  await shot('guide');
  await click('#spec-close');
  for (let i=0;i<12;i++) {
    const root = i===0 ? '#choices' : i===6 ? '#second-set-choices' : '#normal-choices';
    await click(root+' .choice',i%3);
    await page.waitForFunction(() => !document.querySelector('#active').hidden,null,{polling:20,timeout:3000});
    if (!i) {
      await tick(1000);
      await click('#play-toggle');
      const turn = await page.textContent('#turn');
      await tick(500);
      assert.equal(await page.textContent('#turn'), turn);
      for (const rate of ['4','8','1']) {
        await click('#speed-cycle');
        assert((await page.textContent('#speed-cycle')).startsWith(rate));
      }
      await page.evaluate(() => {
        const field = document.querySelector('#field'), rect = field.getBoundingClientRect();
        for (let y=0;y<18;y++) for (let x=0;x<28;x++) {
          for (const type of ['pointerdown','pointerup']) {
            field.dispatchEvent(new PointerEvent(type,{pointerId:1,isPrimary:true,button:0,
              clientX:rect.left+(x+.5)*rect.width/28,clientY:rect.top+(y+.5)*rect.height/18}));
          }
          if (document.querySelector('#animal-hp').dataset.pinnedId) return;
        }
        throw new Error('Could not select an individual');
      });
      await shot('paused-hp');
      await click('#unpin');
      await click('#play-toggle');
    }
    await tick(60000);
    await tick(1000);
    trace['stage'+i] = digest(await page.textContent('#diagnostic'));
    if (i===0 || i===5 || i===6 || i===11) await shot('end'+i);
    if (i===5 || i===11) await click('#replay');
  }
  await shot('best');
  await click('.restored-actions button');
  await click('.restored-actions button',1);
  await click('.saved-row button');
  await shot('saved');
  await click('#best-close');
  await click(width<height?'#mobile-graph-open':'#graph-detail');
  await shot('graph');
  await click(width<height?'#mobile-copy-results':'#copy-results');
  const csv = await page.evaluate(() => window.csv);
  assert(csv && csv.trim().split('\n').length>=13);
  trace.csv = digest(csv);
  for (const key of ['bestRuns','savedRuns']) {
    const data = await page.evaluate(k => localStorage.getItem('ecologicalite.'+k+'.v1r-score-1'),key);
    assert.equal(JSON.parse(data)[0].record.results.length,12);
    trace[key] = digest(data);
  }
  await click('#graph-detail-close');
  const seed = await page.inputValue('#seed');
  await click('#mobile-quit');
  await click('#quit-retry');
  assert.equal(await page.inputValue('#seed'),seed);
  await click('#mobile-quit');
  await click('#quit-new');
  assert.notEqual(await page.inputValue('#seed'),seed);
  assert.deepEqual(errors,[]);
  await page.close();
  return trace;
}

async function main() {
  await new Promise(ok => server.listen(0,'127.0.0.1',ok));
  const binary = process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'};
  const browser = await chromium.launch({...binary,args:['--disable-gpu','--disable-accelerated-2d-canvas']});
  try {
    for (const [w,h] of sizes) {
      const base = await exercise(browser,files[0],w,h);
      for (const path of files.slice(1)) {
        const trace = await exercise(browser,path,w,h);
        const diff = Object.keys(base).filter(k => trace[k]!==base[k]);
        console.log(w,h,path,diff.length ? 'Differences: '+diff.join(', ') : 'OK');
        if (diff.length) process.exitCode=1;
      }
    }
  } finally { await browser.close(); }
}
main().catch(e => {console.error(e);process.exitCode=1;}).finally(() => server.close());
