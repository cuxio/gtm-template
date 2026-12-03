import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {harness, section, source} from './harness.mjs';

test('parent global permissions do not authorize undeclared nested fields', () => {
  const h = harness();
  assert.throws(() => h.api.setInWindow('_cuxSettings.undeclared', true, true), /Missing read permission/);
  assert.throws(() => h.api.copyFromWindow('_cuxSettings.undeclared'), /Missing read permission/);
});

test('exports the reviewed source, defaults, icon and least-privilege endpoints', () => {
  assert.equal(section('SANDBOXED_JS_FOR_WEB_TEMPLATE'), source.trim());
  const info = JSON.parse(section('INFO'));
  assert.deepEqual(info.containerContexts, ['WEB']);
  assert.equal(info.categories.length, 3);
  const icon = Buffer.from(info.brand.thumbnail.split(',')[1], 'base64');
  assert.equal(icon.readUInt32BE(16), 48); assert.equal(icon.readUInt32BE(20), 48);
  assert.ok(icon.length < 50 * 1024);
  assert.deepEqual(icon, readFileSync(new URL('../assets/icon.png', import.meta.url)));
  const fields = JSON.parse(section('TEMPLATE_PARAMETERS'));
  assert.equal(fields.find(field => field.name === 'crossSubdomain').defaultValue, true);
  const permissions = JSON.parse(section('WEB_PERMISSIONS'));
  assert.deepEqual(permissions.map(p => p.instance.key.publicId), ['inject_script', 'access_globals', 'access_consent', 'logging', 'access_template_storage']);
  assert.equal(permissions[0].instance.param[0].value.listItem[0].string, 'https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c');
});

test('denial writes no CUX globals and subscribes once; later grant starts the SDK', () => {
  const h = harness({granted: false});
  assert.deepEqual(h.run(), {success: 1, failure: 0});
  h.run();
  assert.equal(h.loads.length, 0); assert.equal(h.writes.length, 0); assert.equal(h.subscriptions.length, 1);
  h.consent(true);
  assert.equal(h.loads.length, 1);
  assert.equal(h.window._cuxSettings.id, 'fixture');
  assert.equal(h.window._cuxSettings.crossSubdomain, true);
});

test('withdrawal in flight changes the admission hook before script execution', () => {
  const h = harness(); h.run();
  const guard = h.window._cuxSettings.canStart;
  assert.equal(guard(), true); h.consent(false);
  assert.equal(guard(), false); assert.equal(h.calls.length, 0);
  h.consent(true); assert.equal(guard(), true); assert.equal(h.loads.length, 2);
  assert.equal(h.loads[1].cacheToken, undefined, 'Consent restart requires script evaluation');
});

test('a consent restart queues into the current backlog even if the send stub survives', () => {
  const h = harness(); h.run();
  const oldQueue = h.window._cux_q, send = h.window._cux.send;
  h.consent(false); h.consent(true);
  assert.equal(h.window._cux.send, send);
  send('customEvent', {name: 'after-regrant'});
  assert.notEqual(h.window._cux_q, oldQueue);
  assert.equal(oldQueue.length, 0); assert.equal(h.window._cux_q[0].p.name, 'after-regrant');
});

test('does not inject if the admission check cannot be installed', () => {
  const h = harness();
  const set = h.api.setInWindow;
  h.api.setInWindow = (key, ...args) => key === '_cuxSettings.canStart' ? false : set(key, ...args);
  assert.equal(h.run().failure, 1);
  assert.equal(h.loads.length, 0);
});

test('withdrawal calls existing forced teardown with the instance as receiver', () => {
  const h = harness(); h.run();
  let closed = 0;
  h.window._cux = {instance: true, disconnect(force) {
    assert.equal(this.instance, true); assert.equal(force, true); closed++;
    h.window._cux = undefined; h.window._cuxSettings = undefined; h.window._cux_q = [];
  }};
  h.consent(false); assert.equal(closed, 1);
  h.consent(true); assert.equal(h.loads.length, 2); assert.equal(h.window._cuxSettings.id, 'fixture');
  h.consent(false); // Placeholder before the second download has no disconnect method.
  assert.equal(closed, 1);
});

test('preserves queued commands and sends only correctly shaped pre-load messages', () => {
  const queue = [{n: 'before', p: {value: 1}}];
  const h = harness({window: {_cux_q: queue}}); h.run();
  h.window._cux.send('customEvent', {name: 'new'});
  assert.equal(h.window._cux_q, queue);
  assert.equal(queue.length, 2); assert.equal(queue[1].n, 'customEvent');
  assert.equal(queue[1].p.name, 'new'); assert.equal(queue[1].t, 123456);
  h.consent(false); h.window._cux.send('blocked', {}); assert.equal(queue.length, 2);
});

test('repeated firing leaves the running Analyzer and its send method intact', () => {
  const h = harness(); h.run();
  const analyzer = {instance: true, send() {}, disconnect() {}};
  h.window._cux = analyzer;
  const send = analyzer.send;
  h.run(); assert.equal(h.window._cux, analyzer); assert.equal(analyzer.send, send);
  assert.equal(h.subscriptions.length, 1);
  // No template-owned instance lock: both evaluations delegate to Analyzer.
  assert.equal(h.loads.length, 2);
});

test('fails without mutation for a conflicting existing installation or template configuration', () => {
  for (const settings of [{id: 'other', crossSubdomain: true}, {id: 'fixture'}, null, 'invalid']) {
    const h = harness({window: {_cuxSettings: settings}});
    assert.equal(h.run().failure, 1); assert.equal(h.writes.length, 0); assert.equal(h.loads.length, 0);
  }
  const h = harness(); h.run();
  assert.equal(h.run({projectToken: 'other'}).failure, 1);
  assert.equal(h.run({projectToken: 'fixture', crossSubdomain: false}).failure, 1);
  assert.equal(h.subscriptions.length, 1);
});

test('supports explicit cross-subdomain false and trims the project token', () => {
  const h = harness(); h.run({projectToken: '  fixture  ', crossSubdomain: false});
  assert.equal(h.window._cuxSettings.id, 'fixture'); assert.equal(h.window._cuxSettings.crossSubdomain, false);
});

test('does not replace settings fields from a compatible existing installation', () => {
  const settings = {id: 'fixture', crossSubdomain: true, custom: 'preserve'};
  const h = harness({window: {_cuxSettings: settings}}); h.run();
  assert.equal(h.window._cuxSettings, settings); assert.equal(settings.custom, 'preserve');
});

test('script callbacks terminate the GTM execution exactly once per load outcome', () => {
  for (const outcome of ['success', 'failure']) {
    const h = harness(), result = h.run();
    assert.equal(result.success + result.failure, 0);
    h.loads[0][outcome](); assert.equal(result[outcome], 1);
  }
});

test('documents GTM unset-consent semantics without promising fail-closed CMP defaults', () => {
  const h = harness({granted: undefined}); h.run();
  assert.equal(h.loads.length, 1);
});

test('invalid field types cannot create subscriptions or load code', () => {
  for (const fields of [{}, {projectToken: ' '}, {projectToken: 1}, {projectToken: 'fixture', crossSubdomain: 'false'}]) {
    const h = harness(); assert.equal(h.run(fields).failure, 1);
    assert.equal(h.subscriptions.length, 0); assert.equal(h.loads.length, 0);
  }
});

// Run the embedded GTM scenarios too. This validates their API assertions locally;
// it does not replace running the Tests tab in Google's actual Template Editor.
for (const scenario of JSON.parse(section('TESTS')).scenarios) {
  test('embedded GTM scenario: ' + scenario.name, () => {
    const h = harness(), spies = new Map();
    const api = Object.fromEntries(Object.entries(h.api).map(([name, value]) => [name, typeof value === 'function' ? (...args) => {
      if (!spies.has(name)) spies.set(name, []); spies.get(name).push(args); return value(...args);
    } : value]));
    const data = {gtmOnSuccess: () => spies.set('gtmOnSuccess', [...(spies.get('gtmOnSuccess') || []), []]),
      gtmOnFailure: () => spies.set('gtmOnFailure', [...(spies.get('gtmOnFailure') || []), []])};
    const context = {
      require: name => api[name],
      mock: (name, value) => {api[name] = (...args) => {
        spies.set(name, [...(spies.get(name) || []), args]); return typeof value === 'function' ? value(...args) : value;
      };},
      runCode: fields => vm.runInNewContext(`(function(data) {${source}\n})(data);`, {...context, data: {...data, ...fields}}, {timeout: 1000}),
      assertApi: name => ({
        wasCalled: () => assert.ok(spies.get(name)?.length, name + ' was not called'),
        wasNotCalled: () => assert.equal(spies.get(name)?.length || 0, 0, name + ' was called'),
        wasCalledWith: (...expected) => assert.ok(spies.get(name)?.some(args => {
          try {assert.deepEqual(JSON.parse(JSON.stringify(args)), JSON.parse(JSON.stringify(expected))); return true;} catch {return false;}
        }), name + ' arguments differ'),
      }),
    };
    vm.runInNewContext(scenario.code, context, {timeout: 1000});
  });
}
