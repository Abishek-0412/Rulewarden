import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Runs git with an argument list (never a shell). */
export async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await run('git', ['-c', 'core.quotepath=false', ...args], { cwd, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' });
  return stdout;
}

/** A file's text at a revision (`HEAD:path`, `:path` for the index), or null if it is not there. */
export const show = (cwd: string, spec: string) => git(cwd, ['show', spec]).catch(() => null);

/** git's empty tree, used as "before" in a repo with no commits yet. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** HEAD, or the empty tree when there are no commits yet. */
export const headOrEmpty = (cwd: string) =>
  git(cwd, ['rev-parse', '--verify', '-q', 'HEAD']).then(
    (s) => s.trim(),
    () => EMPTY_TREE,
  );
