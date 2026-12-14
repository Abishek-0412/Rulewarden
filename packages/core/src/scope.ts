import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { git, headOrEmpty, show } from './exec.js';

/** What to check: staged changes (pre-commit), the working tree (an agent before it commits), or a commit range (CI). */
export type Scope = { staged: true } | { working: true } | { base: string; head?: string };

export interface Sides {
  /** Extra arguments for `git diff`. */
  diff: string[];
  /** The commit range whose messages are checked, if any. */
  range?: string;
  /** Whether untracked files count as added. */
  untracked: boolean;
  read(path: string): Promise<string | null>;
  readBefore(path: string): Promise<string | null>;
}

/** Branch, tag or commit names; never starting with '-', so a ref cannot be read as a git option. */
const SAFE_REF = /^[\w.][\w./@^~-]{0,199}$/;

const readDisk = (cwd: string) => (path: string) => readFile(join(cwd, path), 'utf8').catch(() => null);

/** Resolves a scope into what to diff and how to read each side. */
export async function resolveScope(cwd: string, scope: Scope): Promise<Sides> {
  if ('base' in scope) {
    for (const ref of [scope.base, scope.head ?? 'HEAD']) if (!SAFE_REF.test(ref)) throw new Error(`Not a valid git ref: ${ref}`);
    const head = scope.head ?? 'HEAD';
    const before = (await git(cwd, ['merge-base', scope.base, head])).trim();
    return {
      diff: [before, head],
      range: `${before}..${head}`,
      untracked: false,
      read: (p) => show(cwd, `${head}:${p}`),
      readBefore: (p) => show(cwd, `${before}:${p}`),
    };
  }
  const before = await headOrEmpty(cwd);
  const readBefore = (p: string) => show(cwd, `${before}:${p}`);
  if ('staged' in scope) return { diff: ['--cached', before], untracked: false, read: (p) => show(cwd, `:${p}`), readBefore };
  return { diff: [before], untracked: true, read: readDisk(cwd), readBefore };
}
