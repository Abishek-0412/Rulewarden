import { dirname, extname, basename } from 'node:path/posix';
import { matcher } from '../glob.js';
import type { Checker } from '../types.js';
import { violation } from '../violation.js';

/** Fills {dir}, {name} and {ext} from a changed file, e.g. {dir}/{name}.test.ts. */
export function pairedPath(template: string, path: string): string {
  const ext = extname(path);
  const values: Record<string, string> = { dir: dirname(path), name: basename(path, ext), ext: ext.slice(1) };
  return template.replace(/\{(dir|name|ext)\}/g, (_, key: string) => values[key] as string).replace(/^\.\//, '');
}

/** A changed file whose partner (usually its test) did not change too. */
export const checkPair: Checker<'pair'> = (rule, { files, changes }) => {
  const when = matcher([rule.when], false);
  const changed = new Set(changes.files.map((f) => f.path));
  return files
    .filter((f) => f.status !== 'deleted' && when(f.path))
    .map((f) => ({ f, partner: pairedPath(rule.require, f.path) }))
    .filter(({ f, partner }) => partner !== f.path && !changed.has(partner))
    .map(({ f, partner }) => violation(rule, `${f.path} changed but ${partner} did not`, { file: f.path }));
};
