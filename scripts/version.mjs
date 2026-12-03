import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const [sha, ...notes] = process.argv.slice(2);
if (!/^[a-f0-9]{40}$/.test(sha || '') || !notes.join(' ').trim()) throw Error('Usage: npm run version:gallery -- <full-template-commit-SHA> <change notes>');
const git = args => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
if (git(['rev-parse', '--show-prefix']) !== '') throw Error('Run only in the standalone template repository, with template.tpl at its root.');
if (git(['rev-parse', '--verify', `${sha}^{commit}`]) !== sha) throw Error('SHA must identify a commit.');
const source = execFileSync('git', ['show', `${sha}:template.tpl`], {cwd: root, encoding: 'utf8'});
if (source !== readFileSync(new URL('../template.tpl', import.meta.url), 'utf8')) throw Error('Commit template does not match the candidate.');
const target = new URL('../metadata.yaml', import.meta.url);
const metadata = readFileSync(target, 'utf8');
if (metadata.includes(`sha: ${sha}`)) throw Error('Version already listed.');
const entry = `versions:\n  - sha: ${sha}\n    changeNotes: ${JSON.stringify(notes.join(' '))}`;
writeFileSync(target, metadata.replace(/^versions:(?: \[\])?$/m, entry));
console.log('Updated metadata.yaml. Review and commit it separately; nothing was pushed.');
