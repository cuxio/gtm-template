import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
test('exports without overwriting and records only a real matching standalone template commit', () => {
  const temporary = mkdtempSync(path.join(tmpdir(), 'cux-gtm-release-'));
  const target = path.join(temporary, 'standalone');
  const run = (command, args, cwd = target) => execFileSync(command, args, {cwd, encoding: 'utf8', stdio: 'pipe'}).trim();
  const reject = (script, args, cwd = target) => {
    const result = spawnSync(process.execPath, [script, ...args], {cwd, encoding: 'utf8'});
    assert.notEqual(result.status, 0, 'Unsafe release operation was accepted');
  };
  try {
    run(process.execPath, ['scripts/export.mjs', target], root);
    assert.equal(existsSync(path.join(target, '.git')), false);
    for (const name of ['template.tpl', 'metadata.yaml', 'LICENSE']) assert.ok(existsSync(path.join(target, name)));
    for (const name of ['docs/INSTALLATION.md', 'MAINTAINING.md', '.github/ISSUE_TEMPLATE/bug_report.yml']) assert.ok(existsSync(path.join(target, name)));
    for (const name of ['SUBMISSION.md', 'AGENTS.md']) assert.equal(existsSync(path.join(target, name)), false, 'Internal workspace records must not be exported');
    reject('scripts/export.mjs', [target], root);
    run(process.execPath, ['scripts/build.mjs', '--check']);
    const terms = path.join(target, 'src/gallery-terms.txt');
    const originalTerms = existsSync(terms) ? readFileSync(terms, 'utf8') : null;
    const originalTemplate = readFileSync(path.join(target, 'template.tpl'), 'utf8');
    if (originalTerms !== null) rmSync(terms);
    run(process.execPath, ['scripts/build.mjs']);
    assert.ok(!readFileSync(path.join(target, 'template.tpl'), 'utf8').includes('___TERMS_OF_SERVICE___'));
    const fixtureBody = 'TEST FIXTURE ONLY: not an acceptance or agreement.';
    writeFileSync(terms, fixtureBody);
    run(process.execPath, ['scripts/build.mjs']);
    const withTerms = readFileSync(path.join(target, 'template.tpl'), 'utf8');
    assert.ok(withTerms.includes('___TERMS_OF_SERVICE___\n\n'+fixtureBody+'\n'));
    assert.ok(withTerms.indexOf('___TERMS_OF_SERVICE___') < withTerms.indexOf('___INFO___'));
    writeFileSync(terms, '___INFO___\nInvalid nested section');
    reject('scripts/build.mjs', []);
    rmSync(terms);
    if (originalTerms !== null) writeFileSync(terms, originalTerms);
    run(process.execPath, ['scripts/build.mjs']);
    assert.equal(readFileSync(path.join(target, 'template.tpl'), 'utf8'), originalTemplate);
    run('git', ['init', '-b', 'main']);
    run('git', ['add', '.']);
    run('git', ['-c', 'user.name=CUX fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-m', 'Local fixture only']);
    const sha = run('git', ['rev-parse', 'HEAD']);
    reject('scripts/version.mjs', ['0'.repeat(40), 'Invalid release']);
    run(process.execPath, ['scripts/version.mjs', sha, 'Initial release.']);
    assert.ok(readFileSync(path.join(target, 'metadata.yaml'), 'utf8').includes(`sha: ${sha}`));
    reject('scripts/version.mjs', [sha, 'Duplicate']);
    const template = path.join(target, 'template.tpl');
    writeFileSync(template, readFileSync(template, 'utf8') + '\nChanged template');
    reject('scripts/version.mjs', [sha, 'Wrong bytes']);
    reject('scripts/version.mjs', [sha, 'Workspace SHA'], root);
    assert.equal(run('git', ['remote']), '', 'Export/version must never configure a remote');
  } finally {rmSync(temporary, {recursive: true, force: true});}
});
