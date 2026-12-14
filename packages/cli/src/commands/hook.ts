import { readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { type Command, EXIT, type Io } from '../io.js';
import { git, repoRoot } from '../repo.js';

const MARK = '# rulewarden pre-commit hook';

/** Runs the project's own copy first, then a global one; never downloads code at commit time. */
const SCRIPT = `#!/bin/sh
${MARK}
if [ -x ./node_modules/.bin/rulewarden ]; then exec ./node_modules/.bin/rulewarden check --staged; fi
if command -v rulewarden >/dev/null 2>&1; then exec rulewarden check --staged; fi
echo "Rulewarden is not installed, so the rules were not checked. Install it: npm install --save-dev rulewarden" >&2
`;

/** The pre-commit hook file, honouring core.hooksPath (husky and similar). */
async function hookFile(cwd: string): Promise<string> {
  const root = await repoRoot(cwd);
  return join(resolve(root, await git(root, ['rev-parse', '--git-path', 'hooks'])), 'pre-commit');
}

const read = (file: string) => readFile(file, 'utf8').catch(() => null);

async function install(io: Io): Promise<number> {
  const file = await hookFile(io.cwd);
  const current = await read(file);
  if (current !== null && !current.includes(MARK)) {
    io.err(`A pre-commit hook already exists at ${file}.\nAdd this line to it instead: rulewarden check --staged`);
    return EXIT.failed;
  }
  await mkdir(join(file, '..'), { recursive: true });
  await writeFile(file, SCRIPT, { mode: 0o755 });
  io.out('Installed the pre-commit hook. Each commit is now checked against rulewarden.yaml.');
  return EXIT.ok;
}

async function uninstall(io: Io): Promise<number> {
  const file = await hookFile(io.cwd);
  if (!(await read(file))?.includes(MARK)) {
    io.out('No Rulewarden hook is installed.');
    return EXIT.ok;
  }
  await rm(file);
  io.out('Removed the pre-commit hook.');
  return EXIT.ok;
}

/** rulewarden hook install | uninstall */
export const hook: Command = async ([action], io) => {
  if (action === 'install') return install(io);
  if (action === 'uninstall') return uninstall(io);
  throw new Error('Use: rulewarden hook install | uninstall');
};
