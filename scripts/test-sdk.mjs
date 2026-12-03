// Runs real compiled SDK bytes in an isolated DOM, with mocked local transport.
// No browser, GTM account or production requests are used.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {harness} from '../test/harness.mjs';

if (!process.argv[2]) throw Error('Usage: npm run test:sdk -- /absolute/path/to/sdk/web [compiled-assets-directory]');
const sdk = path.resolve(process.argv[2]);
const directory = path.resolve(process.argv[3] || path.join(sdk, 'dist/production'));
const requireSdk = createRequire(path.join(sdk, 'package.json'));
const {JSDOM, VirtualConsole} = requireSdk('jsdom');
const analyzerBytes = readFileSync(path.join(directory, 'analyzer.js'), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
  const errors = [], wires = [], requests = [];
  const console = new VirtualConsole(); console.on('jsdomError', error => errors.push(error.message));
  const dom = new JSDOM('<!doctype html><html><head></head><body><p>Fixture</p><input value="PRIVATE-INPUT"></body></html>', {
    url: 'https://store.fixture.example/products/test', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: console,
  });
  const {window} = dom;
  window.dataLayer = [{event: 'fixture-initial'}];
  window.WebSocket = class {
    constructor(url) {this.url = url; this.readyState = 1; this.OPEN = 1; this.frames = []; wires.push(this);}
    send(data) {this.frames.push(JSON.parse(data));}
    close() {this.readyState = 3;}
  };
  const append = window.document.head.appendChild.bind(window.document.head);
  window.document.head.appendChild = node => {
    const result = append(node);
    if (node.src) requests.push(node.src);
    if (/\/(collector|integrations)\.js\?/.test(node.src)) {
      const name = new URL(node.src).pathname.split('/').pop();
      window.queueMicrotask(() => {window.eval(readFileSync(path.join(directory, name), 'utf8')); node.onload?.();});
    }
    return result;
  };
  // Outside-only evaluation intentionally also covers the no-currentScript path.
  const evaluate = () => window.eval(analyzerBytes);
  const load = (h, index) => {evaluate(); h.loads[index].success();};
  const ready = async wire => {
    wire.onopen();
    wire.onmessage({data: JSON.stringify(['ready', {integrations: ['gtmCapture'], recording: {maskAllInputs: true}, privacy: {}}])});
    await settle(); await settle();
  };
  return {window, wires, requests, errors, evaluate, load, ready, close: () => {window._cux?.disconnect?.(true); window.close();}};
}

{
  const f = fixture();
  try {
    f.evaluate();
    assert.equal(f.wires.length, 0, 'A late entry script after forced teardown must stay inert without settings');
    assert.equal(f.errors.length, 0);
  } finally {f.close();}
}

for (const [hook, expected] of [[undefined, 1], [() => true, 1], [() => false, 0], [() => {throw Error('CMP unavailable');}, 0], [true, 0]]) {
  const f = fixture();
  try {
    f.window._cuxSettings = {id: 'fixture', crossSubdomain: true};
    if (hook !== undefined) f.window._cuxSettings.canStart = hook;
    f.evaluate();
    assert.equal(f.wires.length, expected);
    assert.equal(f.errors.length, 0);
  } finally {f.close();}
}

const f = fixture();
try {
  const h = harness({window: f.window, granted: false});
  h.run(); assert.equal(h.loads.length, 0); assert.equal(f.wires.length, 0);
  h.consent(true); assert.equal(h.loads.length, 1);
  h.window._cux.send('customEvent', {name: 'discard-on-withdrawal'});
  h.consent(false);
  assert.equal(h.window._cux_q.length, 0);
  f.load(h, 0); assert.equal(f.wires.length, 0, 'Withdrawal before evaluation must prevent the first connection');

  h.consent(true); f.load(h, 1); assert.equal(f.wires.length, 1);
  const analyzer = f.window._cux;
  await f.ready(f.wires[0]);
  assert.equal(analyzer.collector.isRecording, true);
  assert.equal(f.requests.filter(url => url.includes('/collector.js')).length, 1);
  h.run(); f.load(h, 2);
  assert.equal(f.window._cux, analyzer); assert.equal(f.wires.length, 1, 'Analyzer must own duplicate-instance protection');
  f.window._cux.send('customEvent', {name: 'fixture-event'});
  f.window._cux.pause(); await settle();
  assert.ok(f.wires[0].frames.some(frame => frame[0] === 'persist' && frame[1]?.action === 'customEvent'));
  const mutations = f.wires[0].frames.filter(frame => frame[0] === 'persist' && frame[1]?.action === 'mutate').flatMap(frame => frame[1].data);
  assert.ok(mutations.some(event => event.type === 2), 'Real rrweb snapshot missing');
  assert.ok(!JSON.stringify(mutations).includes('PRIVATE-INPUT'), 'Input masking regression');

  h.consent(false);
  assert.equal(f.wires[0].readyState, 3); assert.equal(f.window._cux, undefined);
  assert.equal(analyzer.disposed, true);
  h.consent(true); f.load(h, 3); await f.ready(f.wires[1]);
  assert.equal(f.wires.length, 2); assert.notEqual(f.window._cux, analyzer);
  assert.equal(f.window._cux.collector.isRecording, true);
  assert.equal(f.errors.length, 0, f.errors.join('; '));
  console.log('Compiled SDK: ordinary/allowed/denied/invalid bootstrap, in-flight withdrawal, rrweb masking, duplicate firing, forced teardown and regrant passed.');
} finally {f.close();}

const pending = fixture();
try {
  const h = harness({window: pending.window}); h.run(); pending.load(h, 0);
  const analyzer = pending.window._cux;
  h.consent(false);
  assert.equal(pending.wires[0].readyState, 3);
  assert.equal(analyzer.disposed, true); assert.equal(pending.window._cux, undefined);
  assert.equal(analyzer.collector, undefined);
  h.consent(true); pending.load(h, 1); await pending.ready(pending.wires[1]);
  assert.equal(pending.window._cux.collector.isRecording, true);
  assert.equal(pending.errors.length, 0);
  console.log('Compiled SDK: withdrawal before initial Ready and subsequent recording restart passed.');
} finally {pending.close();}
