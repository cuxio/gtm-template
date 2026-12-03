// Real compiled SDK on owned loopback HTTP/WS receivers; no GTM/production writes.
// Usage: node scripts/test-sdk-browser.cjs SDK_ROOT FROZEN_ASSETS PUBLIC_BASELINE CHROME DEPENDENCIES
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const argumentPaths = process.argv.slice(2);
assert.equal(argumentPaths.length, 5, 'Supply SDK root, frozen assets, public baseline, Chrome and dependency directory');
const [sdk, assets, baseline, chrome, dependencies] = argumentPaths.map(value => path.resolve(value));
const requireBrowser = createRequire(path.join(dependencies, 'package.json'));
const puppeteer = requireBrowser('puppeteer-core');
const {WebSocketServer} = requireBrowser('ws');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
for (const directory of [assets, baseline]) {
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json')));
  for (const [name, identity] of Object.entries(manifest.assets)) {
    assert.equal(digest(fs.readFileSync(path.join(directory, name))), identity.sha256, name);
  }
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, message) {
  const deadline = Date.now() + 10000;
  while (!(await check())) { assert.ok(Date.now() < deadline, message); await wait(20); }
}
async function qualify() {
  let browser, holdReady = false;
  const held = [], wires = [], requests = [], errors = [], checks = [], deniedRequests = [];
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://fixture.invalid');
    requests.push(url.pathname);
    if (url.pathname.endsWith('.js')) {
      const directory = url.searchParams.has('legacy') ? baseline : assets;
      const file = path.join(directory, path.basename(url.pathname));
      if (!fs.existsSync(file)) { response.writeHead(404); response.end(); return; }
      response.setHeader('Content-Type', 'text/javascript');
      response.setHeader('Cache-Control', 'no-store');
      const send = () => response.end(fs.readFileSync(file));
      if (url.searchParams.has('hold')) held.push({response, send}); else send();
      return;
    }
    response.setHeader('Content-Type', 'text/html');
    response.end('<!doctype html><title>Local SDK consent fixture</title><p id="public">Public fixture</p><input value="PRIVATE-CONSENT-INPUT"><div class="cux-exclude">PRIVATE-CONSENT-BLOCK</div>');
  });
  const wss = new WebSocketServer({server});
  const admit = wire => wire.socket.send(JSON.stringify(['ready', {integrations:['gtmCapture'], recording:{maskAllInputs:true}, privacy:{}}]));
  wss.on('connection', (socket, request) => {
    const wire = {socket, frames:[], original:new URL(new URL(request.url, 'http://fixture.invalid').searchParams.get('original')), closed:false};
    wires.push(wire);
    socket.on('message', data => wire.frames.push(JSON.parse(String(data))));
    socket.on('close', () => { wire.closed = true; });
    if (!holdReady) admit(wire);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const domain = 'cux-sdk-qualification.com.pl';
  const origin = host => `http://${host}:${port}`;
  const fixture = async (context, host = '127.0.0.1', kind = 'gate', crossSubdomain = true) => {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (['127.0.0.1', 'shop.'+domain, 'checkout.'+domain].includes(url.hostname) && Number(url.port) === port) request.continue();
      else { deniedRequests.push(request.url()); request.abort(); }
    });
    await page.goto(origin(host));
    await page.evaluate(({kind, crossSubdomain}) => {
      window.allowed = true; window.loaded = 0; window.dataLayer = [{event:'fixture-initial'}];
      window._cuxSettings = {id:'consent-fixture', origin:location.origin, crossSubdomain};
      // Forced teardown removes settings. Like the GTM tag, regrant installs them again.
      window.grant = () => {
        window.allowed = true;
        window._cuxSettings = {id:'consent-fixture', origin:location.origin, crossSubdomain, canStart:() => window.allowed};
      };
      if (kind === 'gate') _cuxSettings.canStart = () => window.allowed;
      if (kind === 'false') _cuxSettings.canStart = () => false;
      if (kind === 'truthy') _cuxSettings.canStart = () => 'yes';
      if (kind === 'invalid') _cuxSettings.canStart = true;
      if (kind === 'throw') _cuxSettings.canStart = () => {throw Error('CMP unavailable');};
      if (kind === 'getter') Object.defineProperty(_cuxSettings, 'canStart', {get(){throw Error('CMP getter unavailable');}});
      const NativeSocket = WebSocket;
      window.WebSocket = class extends NativeSocket {
        constructor(url) {super('ws://'+location.host+'/socket?original='+encodeURIComponent(url));}
      };
    }, {kind, crossSubdomain});
    return page;
  };
  const load = (page, query = '', shopify = null) => page.evaluate(({query, shopify}) => {
    const script = document.createElement('script'); script.src = '/analyzer.js'+query;
    script.onload = () => { window.loaded++; };
    if (shopify !== null) {script.setAttribute('data-cux-shopify-embed',''); script.cuxCanStart = () => shopify;}
    document.head.appendChild(script);
  }, {query, shopify});
  const loaded = (page, count = 1) => page.waitForFunction(count => window.loaded === count, {}, count);
  const recording = page => page.waitForFunction(() => window._cux?.collector?.isRecording && window._cux?.integrations);
  const noIdentity = async page => assert.deepEqual(await page.evaluate(() => ({
    local:Object.keys(localStorage).filter(key => key.startsWith('_cux_')),
    tab:Object.keys(sessionStorage).filter(key => key.startsWith('_cux_')),
    cookies:document.cookie.split(';').filter(cookie => cookie.trim().startsWith('_cux_')),
  })), {local:[],tab:[],cookies:[]});
  const run = async (name, check) => {
    const context = await browser.createBrowserContext();
    const start = {wire:wires.length, request:requests.length};
    try {await check(context, start); checks.push(name); console.log(JSON.stringify({check:name,passed:true}));}
    finally {holdReady = false; await context.close();}
  };
  try {
    browser = await puppeteer.launch({executablePath:chrome, headless:true, args:[
      '--no-proxy-server', '--host-resolver-rules=MAP *.'+domain+' 127.0.0.1',
    ]});
    for (const kind of ['false','truthy','invalid','throw','getter']) {
      await run('denied bootstrap: '+kind, async (context, start) => {
        const page = await fixture(context, undefined, kind); await load(page); await loaded(page);
        assert.equal(wires.length, start.wire); await noIdentity(page);
        assert.equal(await page.evaluate(() => typeof window._cux), 'undefined');
        assert.ok(!requests.slice(start.request).some(name => /\/(collector|integrations)\.js/.test(name)));
      });
    }
    await run('legacy installation without callback still records', async context => {
      const page = await fixture(context, undefined, 'absent'); await load(page); await recording(page);
    });
    await run('Shopify admission remains independent', async (context, start) => {
      const page = await fixture(context); await load(page, '', false); await loaded(page);
      assert.equal(wires.length, start.wire); await noIdentity(page);
      await page.evaluate(() => {window.allowed=false;}); await load(page, '', true); await loaded(page, 2);
      assert.equal(wires.length, start.wire); await noIdentity(page);
      await page.evaluate(() => {window.allowed=true;}); await load(page, '', true); await recording(page);
    });
    await run('withdraw during real HTTP download; regrant, masking, duplicate and teardown', async (context, start) => {
      const page = await fixture(context); const index = held.length;
      await load(page, '?hold=1'); await until(() => held.length === index+1, 'Analyzer request not held');
      await page.evaluate(() => {window.allowed=false;}); held[index].send(); await loaded(page);
      assert.equal(wires.length, start.wire); await noIdentity(page);
      await page.evaluate(() => window.grant()); await load(page); await recording(page);
      assert.equal(wires.length, start.wire+1);
      await page.evaluate(() => {window.firstAnalyzer=_cux;}); await load(page); await loaded(page, 3);
      assert.equal(await page.evaluate(() => _cux === firstAnalyzer), true); assert.equal(wires.length, start.wire+1);
      await page.evaluate(() => {_cux.send('customEvent',{name:'fixture-event'});document.querySelector('#public').textContent='Changed public fixture';});
      await wait(1100); await page.evaluate(() => _cux.pause());
      const wire = wires.at(-1), mutations = wire.frames.filter(([name, frame]) => name==='persist' && frame.action==='mutate').flatMap(([,frame]) => frame.data);
      assert.ok(mutations.some(event => event.type===2), 'Real rrweb FullSnapshot missing');
      assert.ok(mutations.some(event => event.type===3), 'Real DOM mutation missing');
      assert.ok(wire.frames.some(([name, frame]) => name==='persist' && frame.action==='customEvent'));
      assert.ok(!JSON.stringify(wire.frames).includes('PRIVATE-CONSENT-'), 'Masking leaked private fixture');
      const lateCopy = held.length;
      await load(page, '?hold=late-copy');
      await until(() => held.length===lateCopy+1, 'Duplicate Analyzer request not held');
      await page.evaluate(() => {window.allowed=false; _cux.disconnect(true);});
      await until(() => wire.closed, 'Withdrawal did not close transport'); await noIdentity(page);
      const frameCount = wire.frames.length;
      await page.evaluate(() => {document.querySelector('#public').textContent='After withdrawal'; dataLayer.push({event:'after-withdrawal'});});
      await wait(250); assert.equal(wire.frames.length, frameCount);
      held[lateCopy].send(); await loaded(page, 4); assert.equal(wires.length, start.wire+1);
      await page.evaluate(() => window.grant()); await load(page); await recording(page);
      assert.equal(wires.length, start.wire+2);
    });
    await run('withdraw before Ready and regrant', async (context, start) => {
      holdReady = true; const page = await fixture(context); await load(page); await loaded(page);
      await until(() => wires.length===start.wire+1, 'Missing pending socket');
      await page.evaluate(() => {window.allowed=false;_cux.disconnect(true);});
      await until(() => wires.at(-1).closed, 'Pending socket not closed'); await noIdentity(page);
      assert.equal(wires.at(-1).frames.length, 0);
      holdReady = false; await page.evaluate(() => window.grant()); await load(page); await recording(page);
    });
    await run('negative control: public Analyzer misses withdrawal during download', async (context, start) => {
      const page = await fixture(context); const index = held.length;
      await load(page, '?hold=1&legacy=1'); await until(() => held.length===index+1, 'Public Analyzer not held');
      await page.evaluate(() => {window.allowed=false;}); held[index].send(); await loaded(page);
      await until(() => wires.length===start.wire+1, 'Negative control did not reproduce missing gate');
      assert.equal(await page.evaluate(() => window.allowed), false);
    });
    for (const cross of [true,false]) {
      await run('real .com.pl subdomain identity, crossSubdomain='+cross, async (context, start) => {
        const first = await fixture(context, 'shop.'+domain, 'gate', cross); await load(first); await recording(first);
        const before = wires[start.wire].original; await first.close();
        const second = await fixture(context, 'checkout.'+domain, 'gate', cross); await load(second); await recording(second);
        const after = wires[start.wire+1].original;
        for (const key of ['user','visit']) {
          assert.ok(before.searchParams.get(key), 'Missing '+key);
          assert.equal(before.searchParams.get(key)===after.searchParams.get(key), cross, key+' identity scope');
        }
        const cookies = await context.cookies();
        if (cross) assert.ok(cookies.some(cookie => cookie.name==='_cux_u' && cookie.domain==='.'+domain));
        else assert.ok(!cookies.some(cookie => cookie.name.startsWith('_cux_')));
      });
    }
    assert.deepEqual(errors, [], 'Browser runtime errors'); assert.deepEqual(deniedRequests, [], 'Unexpected non-fixture traffic');
    return {sdkBootstrapBrowserAcceptance:true, chrome:await browser.version(), checks, sdk, assets,
      analyzerSha256:digest(fs.readFileSync(path.join(assets,'analyzer.js'))),
      publicAnalyzerSha256:digest(fs.readFileSync(path.join(baseline,'analyzer.js'))), productionWrites:false, published:false};
  } finally {
    await browser?.close();
    held.forEach(item => item.response.destroy());
    for (const client of wss.clients) client.terminate();
    wss.close(); await new Promise(resolve => server.close(resolve));
  }
}
qualify().then(result => console.log(JSON.stringify(result))).catch(error => {console.error(error);process.exitCode=1;});
