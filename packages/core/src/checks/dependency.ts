import type { Checker } from '../types.js';
import { violation } from '../violation.js';

const SECTIONS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

/** Package names listed in a package.json text; an unreadable file counts as empty. */
function packages(text: string | null): Set<string> {
  try {
    const json = JSON.parse(text ?? '{}') as Record<string, unknown>;
    return new Set(SECTIONS.flatMap((s) => Object.keys((json[s] as object | undefined) ?? {})));
  } catch {
    return new Set();
  }
}

/** Packages newly added to a package.json that the rule denies, or that are missing from its allow list. */
export const checkDependency: Checker<'dependency'> = async (rule, { files, changes }) => {
  const manifests = files.filter((f) => f.status !== 'deleted' && (f.path === 'package.json' || f.path.endsWith('/package.json')));
  const found = await Promise.all(
    manifests.map(async (f) => {
      const before = packages(await changes.readBefore(f.from ?? f.path));
      return [...packages(await changes.read(f.path))].filter((name) => !before.has(name)).map((name) => ({ f, name }));
    }),
  );
  const deny = new Set(rule.deny ?? []);
  const allow = rule.allow ? new Set(rule.allow) : null;
  return found
    .flat()
    .filter(({ name }) => deny.has(name) || (allow !== null && !allow.has(name)))
    .map(({ f, name }) => violation(rule, `${name} is not an approved dependency`, { file: f.path, excerpt: name }));
};
