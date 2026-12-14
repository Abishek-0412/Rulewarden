import { detectAgent } from './attribution.js';
import { parseAddedLines, parseNameStatus } from './diff.js';
import { git } from './exec.js';
import { type Scope, resolveScope } from './scope.js';
import type { ChangeSet, Commit } from './types.js';
import { untrackedFiles } from './untracked.js';

export type { Scope } from './scope.js';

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

/** The changes in scope, with readers for the files before and after. */
export async function collectChanges({ repoRoot: cwd, scope, env }: CollectOptions): Promise<ChangeSet> {
  const sides = await resolveScope(cwd, scope);
  const [names, hunks, commits, branch, untracked] = await Promise.all([
    git(cwd, ['diff', '--name-status', '-z', '-M', ...sides.diff]),
    git(cwd, ['diff', '-U0', '--no-color', '--no-ext-diff', '--no-prefix', '-M', ...sides.diff]),
    sides.range ? commitsIn(cwd, sides.range) : Promise.resolve([]),
    git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => ''),
    sides.untracked ? untrackedFiles(cwd, sides.read) : Promise.resolve([]),
  ]);
  const added = parseAddedLines(hunks);
  const agent = detectAgent({ commits, branch: branch.trim(), env });
  return {
    files: [...parseNameStatus(names).map((f) => ({ ...f, added: added.get(f.path) ?? [] })), ...untracked],
    commits,
    ...(agent && { agent }),
    read: sides.read,
    readBefore: sides.readBefore,
  };
}
