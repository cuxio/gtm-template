import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const string = value => ({type: 1, string: value});
const boolean = value => ({type: 8, boolean: value});
const list = listItem => ({type: 2, listItem});
const map = values => ({type: 3, mapKey: Object.keys(values).map(string), mapValue: Object.values(values)});
const permission = (publicId, params) => ({
  instance: {key: {publicId, versionId: '1'}, param: Object.entries(params).map(([key, value]) => ({key, value}))},
  isRequired: true,
});
const global = (key, read, write, execute = false) => map({key: string(key), read: boolean(read), write: boolean(write), execute: boolean(execute)});
const info = {
  type: 'TAG', id: 'cvt_temp_public_id', version: 1, displayName: 'CUX Analytics',
  description: 'Install CUX to analyze visits, recordings, heatmaps and user journeys on your website.',
  categories: ['ANALYTICS', 'HEAT_MAP', 'SESSION_RECORDING'],
  containerContexts: ['WEB'], securityGroups: [],
  brand: {id: 'brand_dummy', displayName: 'CUX', thumbnail: 'data:image/png;base64,' + readFileSync(path.join(root, 'assets/icon.png')).toString('base64')},
};
const parameters = [
  {type: 'TEXT', name: 'projectToken', displayName: 'Project token', simpleValueType: true,
    help: 'Copy the id value from your project tracking code in CUX: Project Settings > Data Collection. Do not paste the whole script.',
    valueValidators: [{type: 'NON_EMPTY', errorMessage: 'Enter your CUX project token.'}]},
  {type: 'CHECKBOX', name: 'crossSubdomain', displayName: 'Track across subdomains', simpleValueType: true, checkboxText: 'Track across subdomains', defaultValue: true,
    help: 'Share the CUX identity across subdomains of the same website. Turn off to keep each hostname separate.'},
];
const permissions = [
  permission('inject_script', {urls: list([string('https://dc.cux.io/analyzer.js?v=gtm-consent-a415b04c')])}),
  permission('access_globals', {keys: list([
    global('_cuxSettings', true, true), global('_cuxSettings.canStart', true, true),
    global('_cux_q', true, true), global('_cux', true, true), global('_cux.send', true, true),
    global('_cux.disconnect', true, false, true),
  ])}),
  permission('access_consent', {consentTypes: list([map({consentType: string('analytics_storage'), read: boolean(true), write: boolean(false)})])}),
  permission('logging', {environments: string('debug')}),
  permission('access_template_storage', {}),
];
const sections = {
  INFO: JSON.stringify(info, null, 2),
  TEMPLATE_PARAMETERS: JSON.stringify(parameters, null, 2),
  SANDBOXED_JS_FOR_WEB_TEMPLATE: readFileSync(path.join(root, 'src/template.js'), 'utf8').trimEnd(),
  WEB_PERMISSIONS: JSON.stringify(permissions, null, 2),
  // JSON is a YAML subset, so the same scenarios run in GTM and in our local runner.
  TESTS: JSON.stringify({scenarios: JSON.parse(readFileSync(path.join(root, 'test/scenarios.json'), 'utf8'))}, null, 2),
  NOTES: 'Gallery candidate. Follow MAINTAINING.md for testing and submission. Publishing this repository does not publish a GTM container.',
};
// Optional verbatim body from an authorized editor export. Building never accepts Terms.
const termsPath = path.join(root, 'src/gallery-terms.txt');
let termsBody;
if (existsSync(termsPath)) {
  const terms = readFileSync(termsPath, 'utf8').trim();
  if (!terms || /^___[A-Z_]+___/m.test(terms)) throw Error('gallery-terms.txt must contain only the exported Terms section body.');
  termsBody = terms;
}
const exportedSections = termsBody ? {TERMS_OF_SERVICE: termsBody, ...sections} : sections;
const output = '// Copyright 2026 CUX Research Sp. z o. o.\n// SPDX-License-Identifier: Apache-2.0\n\n'
  + Object.entries(exportedSections).map(([key, value]) => `___${key}___\n\n${value}\n`).join('\n\n');
const target = path.join(root, 'template.tpl');
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== output) throw Error('template.tpl is stale. Run npm run build from extensions/cux-gtm-template.');
  console.log('template.tpl matches its source, icon, fields, permissions and tests.');
} else {
  writeFileSync(target, output);
  console.log('Built template.tpl');
}
