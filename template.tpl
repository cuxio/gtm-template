// Copyright 2026 CUX Research Sp. z o. o.
// SPDX-License-Identifier: Apache-2.0

___TERMS_OF_SERVICE___

By creating or modifying this file you agree to Google Tag Manager's Community
Template Gallery Developer Terms of Service available at
https://developers.google.com/tag-manager/gallery-tos (or such other URL as
Google may provide), as modified from time to time.


___INFO___

{
  "type": "TAG",
  "id": "cvt_temp_public_id",
  "version": 1,
  "displayName": "CUX Analytics",
  "description": "Install CUX to analyze visits, recordings, heatmaps and user journeys on your website.",
  "categories": [
    "ANALYTICS",
    "HEAT_MAP",
    "SESSION_RECORDING"
  ],
  "containerContexts": [
    "WEB"
  ],
  "securityGroups": [],
  "brand": {
    "id": "brand_dummy",
    "displayName": "CUX",
    "thumbnail": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAADsOAAA7DgHMtqGDAAAD7UlEQVRoge1aaU8TQRjuXzFR/4V+8Phdhh13yuERYzRgyy1CUAQUvIFyo1zGg8MjUfmA0p1tt7uUFimveWeZ7vZKt0vMgPZNnoRhZ6fP814zzTQQKGI1qnaRqFqIULamqMwilIEMKCqzFMpWFardIUHtQqCcUbp1WlG1cVmESVloEUXZOlWUPAnqZxVV0+WTZGWiouk1qn6mmOePPHniRIJdor9OOt6nbFQ+KVZpJMadgj0ChIgP1KjR8wGFsrBsIsQvVK0J02dNOhHqD9hiUYApmwjxDzNwBEjAYVAVQKoRYNUUAtlpQKpFTP/RNhqs16H3gQkTU0lYXErB4rKDUIvB53T3JmBhMQVDTyw+fvZimz+/15Moue6rUXtOx10DWtuN7JptHfaabtQ26DC/sMOfP3+57V1A/6AJppWBUna/z+TzxieTfLy2nubjz192+XhkrPDDBH5s/OZznj6zQK1lsLlpj+PxDNRd0XPmvpnf4c8yGYDmVsObAPSQsFRqH9Y/pXO8745AT2+CR2f4qeVLAKEM7jTHOUE0jKaY19phwP6+/f/pmR1vKYRhFS+9e5+C+qu5HikHPwIIZTA1bUcSras7wVOHsT0+1rQ9ns6eBHz7bi+ORC4HKy8qvwJoHYNo1CYci2VgaTnF/0ZnYiQ8FfGV63rW++Ei+fY3BRDKoLnNib6wudfFU6eoACSNtrcHvsgfVgDBol2wixYtkcjwVPIsAAtTVLyf9HELGI0kS87ZOBDwJE8AptHWlp1GIn3aOw3vAhqu6dluUO7FUvjwMc3fn3d1k3wYCftD+gftViwwPeu0TKbbQrCQSxVwgQC3BzHM2KMrFTBxsC+gJ4tF8VZjPOvhsKvOWlz5PzmdhKZwnKdyuTooEBBuMbJRQDE3bsYqEoA9XVj+zokOEQ6KxTNZgTx1ooUtU2ySKAzbuycBiMfDVtYbKAZzdmU1nQP0GM7t6zdhdS0NL0ccsstv7RaI9uXrLkQmkjA7t5Ntk+6dnFDGnwmi7uME36V/Oq01f5cuKQCBmwl6o9KjhPDowlKqoCWKnX3wsVO8re1O6szMFqZKyLVL47HCswAEhhg3ETyg4U6JRSbQGIrzOZ1dCX7YeziQW5CI201xHhlsjZjHj4Ys3ijcc4aGLb4erl+qWAceHcyZSRacDKpf6olkBGQTIFUBVL4XSTWFqHxPkv+5iE3ZJIh/GMf6goOobCVwcKENxxEK1RoDeAMumwjxi2D0HL+pVFQ2Ip0MrRRaxLknJrETRNWix/aiGw2v7/HBcSBfk/9TA2H4QwpFZWPySbJSGC3wfDHDG3C8RMY2JXmfMDkH5CIKNs/+AAqmwy71fYAiAAAAAElFTkSuQmCC"
  }
}


___TEMPLATE_PARAMETERS___

[
  {
    "type": "TEXT",
    "name": "projectToken",
    "displayName": "Project token",
    "simpleValueType": true,
    "help": "Copy the id value from your project tracking code in CUX: Project Settings > Data Collection. Do not paste the whole script.",
    "valueValidators": [
      {
        "type": "NON_EMPTY",
        "errorMessage": "Enter your CUX project token."
      }
    ]
  },
  {
    "type": "CHECKBOX",
    "name": "crossSubdomain",
    "displayName": "Track across subdomains",
    "simpleValueType": true,
    "checkboxText": "Track across subdomains",
    "defaultValue": true,
    "help": "Share the CUX identity across subdomains of the same website. Turn off to keep each hostname separate."
  }
]


___SANDBOXED_JS_FOR_WEB_TEMPLATE___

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


___WEB_PERMISSIONS___

[
  {
    "instance": {
      "key": {
        "publicId": "inject_script",
        "versionId": "1"
      },
      "param": [
        {
          "key": "urls",
          "value": {
            "type": 2,
            "listItem": [
              {
                "type": 1,
                "string": "https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c"
              }
            ]
          }
        }
      ]
    },
    "isRequired": true
  },
  {
    "instance": {
      "key": {
        "publicId": "access_globals",
        "versionId": "1"
      },
      "param": [
        {
          "key": "keys",
          "value": {
            "type": 2,
            "listItem": [
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "key"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  },
                  {
                    "type": 1,
                    "string": "execute"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "_cuxSettings"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  }
                ]
              },
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "key"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  },
                  {
                    "type": 1,
                    "string": "execute"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "_cuxSettings.canStart"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  }
                ]
              },
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "key"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  },
                  {
                    "type": 1,
                    "string": "execute"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "_cux_q"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  }
                ]
              },
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "key"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  },
                  {
                    "type": 1,
                    "string": "execute"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "_cux"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  }
                ]
              },
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "key"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  },
                  {
                    "type": 1,
                    "string": "execute"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "_cux.send"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  }
                ]
              },
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "key"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  },
                  {
                    "type": 1,
                    "string": "execute"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "_cux.disconnect"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  },
                  {
                    "type": 8,
                    "boolean": true
                  }
                ]
              }
            ]
          }
        }
      ]
    },
    "isRequired": true
  },
  {
    "instance": {
      "key": {
        "publicId": "access_consent",
        "versionId": "1"
      },
      "param": [
        {
          "key": "consentTypes",
          "value": {
            "type": 2,
            "listItem": [
              {
                "type": 3,
                "mapKey": [
                  {
                    "type": 1,
                    "string": "consentType"
                  },
                  {
                    "type": 1,
                    "string": "read"
                  },
                  {
                    "type": 1,
                    "string": "write"
                  }
                ],
                "mapValue": [
                  {
                    "type": 1,
                    "string": "analytics_storage"
                  },
                  {
                    "type": 8,
                    "boolean": true
                  },
                  {
                    "type": 8,
                    "boolean": false
                  }
                ]
              }
            ]
          }
        }
      ]
    },
    "isRequired": true
  },
  {
    "instance": {
      "key": {
        "publicId": "logging",
        "versionId": "1"
      },
      "param": [
        {
          "key": "environments",
          "value": {
            "type": 1,
            "string": "debug"
          }
        }
      ]
    },
    "isRequired": true
  },
  {
    "instance": {
      "key": {
        "publicId": "access_template_storage",
        "versionId": "1"
      },
      "param": []
    },
    "isRequired": true
  }
]


___TESTS___

{
  "scenarios": [
    {
      "name": "Loads the fixed endpoint after consent",
      "code": "require('templateStorage').clear();\nmock('copyFromWindow', function() { return undefined; });\nmock('setInWindow', true);\nmock('createQueue', function() {});\nmock('addConsentListener', function() {});\nmock('logToConsole', function() {});\nmock('injectScript', function(url, success) { success(); });\nmock('isConsentGranted', true);\nrunCode({projectToken: 'fixture'});\nassertApi('injectScript').wasCalled();\nassertApi('setInWindow').wasCalledWith('_cuxSettings', {id: 'fixture', crossSubdomain: true}, false);\nassertApi('gtmOnSuccess').wasCalled();"
    },
    {
      "name": "Supports explicit hostname isolation",
      "code": "require('templateStorage').clear();\nmock('copyFromWindow', function() { return undefined; });\nmock('setInWindow', true);\nmock('createQueue', function() {});\nmock('addConsentListener', function() {});\nmock('logToConsole', function() {});\nmock('injectScript', function(url, success) { success(); });\nmock('isConsentGranted', true);\nrunCode({projectToken: 'fixture', crossSubdomain: false});\nassertApi('setInWindow').wasCalledWith('_cuxSettings', {id: 'fixture', crossSubdomain: false}, false);"
    },
    {
      "name": "Denial performs no injection or global write",
      "code": "require('templateStorage').clear();\nmock('copyFromWindow', function() { return undefined; });\nmock('setInWindow', true);\nmock('createQueue', function() {});\nmock('addConsentListener', function() {});\nmock('logToConsole', function() {});\nmock('injectScript', function(url, success) { success(); });\nmock('isConsentGranted', false);\nrunCode({projectToken: 'fixture'});\nassertApi('injectScript').wasNotCalled();\nassertApi('setInWindow').wasNotCalled();\nassertApi('gtmOnSuccess').wasCalled();"
    },
    {
      "name": "Rejects an empty token",
      "code": "require('templateStorage').clear();\nmock('copyFromWindow', function() { return undefined; });\nmock('setInWindow', true);\nmock('createQueue', function() {});\nmock('addConsentListener', function() {});\nmock('logToConsole', function() {});\nmock('injectScript', function(url, success) { success(); });\nmock('isConsentGranted', true);\nrunCode({projectToken: '  '});\nassertApi('injectScript').wasNotCalled();\nassertApi('gtmOnFailure').wasCalled();"
    },
    {
      "name": "Rejects a different existing project",
      "code": "require('templateStorage').clear();\nmock('copyFromWindow', function() { return undefined; });\nmock('setInWindow', true);\nmock('createQueue', function() {});\nmock('addConsentListener', function() {});\nmock('logToConsole', function() {});\nmock('injectScript', function(url, success) { success(); });\nmock('isConsentGranted', true);\nmock('copyFromWindow', {id: 'other', crossSubdomain: true});\nrunCode({projectToken: 'fixture'});\nassertApi('setInWindow').wasNotCalled();\nassertApi('gtmOnFailure').wasCalled();"
    },
    {
      "name": "Reports script load failure",
      "code": "require('templateStorage').clear();\nmock('copyFromWindow', function() { return undefined; });\nmock('setInWindow', true);\nmock('createQueue', function() {});\nmock('addConsentListener', function() {});\nmock('logToConsole', function() {});\nmock('injectScript', function(url, success) { success(); });\nmock('isConsentGranted', true);\nmock('injectScript', function(url, success, failure) { failure(); });\nrunCode({projectToken: 'fixture'});\nassertApi('gtmOnFailure').wasCalled();\nassertApi('gtmOnSuccess').wasNotCalled();"
    }
  ]
}


___NOTES___

Gallery candidate. Follow MAINTAINING.md for testing and submission. Publishing this repository does not publish a GTM container.
