import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { detectAgent } from './attribution.js';
import { parseAddedLines, parseNameStatus } from './diff.js';
import type { ChangeSet, Commit } from './types.js';

const exec = promisify(execFile);

/** Runs git with an argument list (never a shell). */
async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await exec('git', ['-c', 'core.quotepath=false', ...args], { cwd, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' });
  return stdout;
}

const show = (cwd: string, spec: string) => git(cwd, ['show', spec]).catch(() => null);

export type Scope = { staged: true } | { base: string; head?: string };

export interface CollectOptions {
  repoRoot: string;
  scope: Scope;
  env?: NodeJS.ProcessEnv;
}

const SEP = '\x1f';
const END = '\x1e';

async function commitsIn(cwd: string, range: string): Promise<Commit[]> {
  const out = await git(cwd, ['log', `--format=%H${SEP}%an${SEP}%ae${SEP}%B${END}`, range]);
  return out
    .split(END)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => {
      const [sha = '', author = '', email = '', message = ''] = r.split(SEP);
      return { sha, author, email, message: message.trim() };
    });
}

/** Staged changes (for a pre-commit hook) or a commit range (for CI), with readers for each side. */
export async function collectChanges({ repoRoot: cwd, scope, env }: CollectOptions): Promise<ChangeSet> {
  const staged = 'staged' in scope;
  const head = staged ? '' : (scope.head ?? 'HEAD');
  const before = staged ? 'HEAD' : (await git(cwd, ['merge-base', scope.base, head])).trim();
  const diffArgs = staged ? ['--cached'] : [`${before}`, head];
  const [names, hunks, commits, branch] = await Promise.all([
    git(cwd, ['diff', '--name-status', '-z', '-M', ...diffArgs]),
    git(cwd, ['diff', '-U0', '--no-color', '--no-ext-diff', '--no-prefix', '-M', ...diffArgs]),
    staged ? Promise.resolve([]) : commitsIn(cwd, `${before}..${head}`),
    git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => ''),
  ]);
  const added = parseAddedLines(hunks);
  const agent = detectAgent({ commits, branch: branch.trim(), env });
  return {
    files: parseNameStatus(names).map((f) => ({ ...f, added: added.get(f.path) ?? [] })),
    commits,
    ...(agent && { agent }),
    read: (path) => show(cwd, `${head}:${path}`),
    readBefore: (path) => show(cwd, `${before}:${path}`),
  };
}
