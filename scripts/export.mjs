import {cpSync, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
if (!process.argv[2]) throw Error('Usage: npm run export -- /absolute/path/to/new-directory');
const target = resolve(process.argv[2]);
if (target === root || target.startsWith(root)) throw Error('Export outside the source directory.');
execFileSync(process.execPath, ['scripts/build.mjs', '--check'], {cwd: root, stdio: 'inherit'});
// Exclusive destination prevents overwriting an existing repository.
mkdirSync(target);
// Explicit public surface: never include internal execution/submission records.
for (const name of ['template.tpl', 'metadata.yaml', 'LICENSE', 'README.md', 'MAINTAINING.md', 'package.json', '.gitignore', '.github', 'docs', 'assets', 'src', 'scripts', 'test']) {
  cpSync(resolve(root, name), resolve(target, name), {recursive: true, errorOnExist: true, force: false});
}
console.log(`Exported standalone repository files to ${target}. No remote or publication was created.`);
