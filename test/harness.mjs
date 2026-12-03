import vm from 'node:vm';
import {readFileSync} from 'node:fs';

export const source = readFileSync(new URL('../src/template.js', import.meta.url), 'utf8');
export const template = readFileSync(new URL('../template.tpl', import.meta.url), 'utf8');
export function section(name) {
  return template.split(`___${name}___\n\n`)[1].split(/\n\n\n___/)[0].trim();
}
const permissions = JSON.parse(section('WEB_PERMISSIONS'));
const globals = permissions.find(p => p.instance.key.publicId === 'access_globals').instance.param[0].value.listItem.map(entry =>
  Object.fromEntries(entry.mapKey.map((key, index) => [key.string, entry.mapValue[index].string ?? entry.mapValue[index].boolean])));
const copy = value => {
  if (Array.isArray(value)) return value.map(copy);
  if (value && typeof value === 'object') {
    if (Object.getPrototypeOf(value) !== null && Object.getPrototypeOf(value)?.constructor?.name !== 'Object') return undefined;
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, copy(child)]));
  }
  return value;
};

// Models API contracts, not Google's sandbox compiler. Actual GTM import is a release gate.
export function harness({window = {}, granted = true} = {}) {
  const state = new Map(), subscriptions = [], loads = [], logs = [], writes = [], calls = [];
  const read = key => key.split('.').reduce((value, part) => value?.[part], window);
  const check = (key, operation) => {
    if (!globals.some(rule => key === rule.key && rule[operation])) throw Error(`Missing ${operation} permission: ${key}`);
  };
  const write = (key, value, override = false) => {
    check(key, 'read');
    check(key, 'write');
    if (read(key) !== undefined && !override) return false;
    const parts = key.split('.'), field = parts.pop();
    const parent = parts.reduce((value, part) => value[part], window);
    parent[field] = value; writes.push(key); return true;
  };
  const api = {
    getType: value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value,
    getTimestampMillis: () => 123456,
    templateStorage: {getItem: key => state.get(key), setItem: (key, value) => state.set(key, value), clear: () => state.clear()},
    copyFromWindow: key => {check(key, 'read'); return copy(read(key));},
    setInWindow: write,
    createQueue: key => {
      check(key, 'read'); write(key, []);
      const queue = read(key);
      return (...values) => {queue.push(...values);};
    },
    callInWindow: (key, ...args) => {
      check(key, 'execute'); calls.push([key, ...args]);
      const parts = key.split('.'), method = parts.pop();
      const parent = parts.reduce((value, part) => value[part], window);
      return parent[method](...args);
    },
    isConsentGranted: type => {if (type !== 'analytics_storage') throw Error('Unexpected consent type'); return granted !== false;},
    addConsentListener: (type, listener) => subscriptions.push(listener),
    injectScript: (url, success, failure, cacheToken) => {
      if (url !== 'https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c') throw Error('Unapproved endpoint');
      loads.push({url, success, failure, cacheToken});
    },
    logToConsole: message => logs.push(message),
  };
  function run(fields = {projectToken: 'fixture'}) {
    const result = {success: 0, failure: 0};
    const data = {...fields, gtmOnSuccess: () => result.success++, gtmOnFailure: () => result.failure++};
    vm.runInNewContext(`(function(data) {${source}\n})(data);`, {data, require: name => {
      if (!(name in api)) throw Error('Undocumented API: ' + name);
      return api[name];
    }}, {timeout: 1000});
    return result;
  }
  return {api, run, window, loads, logs, writes, calls, state, subscriptions,
    consent(value) {
      const previous = granted; granted = value;
      if ((previous !== false) !== (value !== false)) subscriptions.forEach(listener => listener('analytics_storage', value !== false));
    },
  };
}
