const injectScript = require('injectScript');
const copyFromWindow = require('copyFromWindow');
const setInWindow = require('setInWindow');
const createQueue = require('createQueue');
const callInWindow = require('callInWindow');
const getType = require('getType');
const getTimestampMillis = require('getTimestampMillis');
const isConsentGranted = require('isConsentGranted');
const addConsentListener = require('addConsentListener');
const templateStorage = require('templateStorage');
const log = require('logToConsole');

const token = getType(data.projectToken) === 'string' ? data.projectToken.trim() : '';
const crossSubdomain = data.crossSubdomain !== false;
if (!token || (data.crossSubdomain !== undefined && getType(data.crossSubdomain) !== 'boolean')) {
  log('CUX: enter a project token and a boolean cross-subdomain setting.');
  data.gtmOnFailure();
  return;
}

// This state owns the consent subscription, not Analyzer instance protection.
const configured = templateStorage.getItem('configuration');
if (configured && (configured.token !== token || configured.crossSubdomain !== crossSubdomain)) {
  log('CUX: use one project and one configuration per page.');
  data.gtmOnFailure();
  return;
}

function configurationMatches() {
  const settings = copyFromWindow('_cuxSettings');
  if (settings === undefined) return true;
  return getType(settings) === 'object' && settings !== null && settings.id === token
    && (settings.crossSubdomain === true) === crossSubdomain;
}

if (!configurationMatches()) {
  log('CUX: an existing installation has different settings. Remove it before migrating.');
  data.gtmOnFailure();
  return;
}

function allowed() {
  return isConsentGranted('analytics_storage');
}

function start(onSuccess, onFailure) {
  if (!allowed()) {
    onSuccess();
    return;
  }
  if (!configurationMatches()) {
    log('CUX: an existing installation has different settings.');
    onFailure();
    return;
  }
  setInWindow('_cuxSettings', {id: token, crossSubdomain: crossSubdomain}, false);
  // Analyzer evaluates this hook before opening any transport. An onload check
  // alone would run after Analyzer has already executed.
  if (!setInWindow('_cuxSettings.canStart', allowed, true)) {
    log('CUX: could not install the consent admission check.');
    onFailure();
    return;
  }
  createQueue('_cux_q');
  setInWindow('_cux', {}, false);
  setInWindow('_cux.send', function(name, parameters) {
    if (allowed()) {
      // Resolve the current queue: withdrawal can replace a pending backlog.
      const enqueue = createQueue('_cux_q');
      enqueue({n: name, p: parameters, t: getTimestampMillis()});
    }
  }, false);
  // Deliberately omit cacheToken: after forced teardown a new script evaluation
  // is needed. Analyzer itself prevents a second instance on repeated firing.
  injectScript('https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c', onSuccess, onFailure);
}

if (!configured) {
  templateStorage.setItem('configuration', {token: token, crossSubdomain: crossSubdomain});
  addConsentListener('analytics_storage', function(type, granted) {
    if (granted) {
      start(function() {}, function() { log('CUX: loading failed after consent was granted.'); });
    } else if (getType(copyFromWindow('_cux.disconnect')) === 'function') {
      callInWindow('_cux.disconnect', true);
    } else {
      // Discard the pre-load backlog as well when Analyzer has not started yet.
      setInWindow('_cux_q', [], true);
    }
  });
}

start(data.gtmOnSuccess, data.gtmOnFailure);
