import picomatch from 'picomatch';

/** A matcher for repo paths; dotfiles match too, so .env and .github are covered. */
export function matcher(globs: readonly string[] | undefined, fallback: boolean): (path: string) => boolean {
  if (!globs || globs.length === 0) return () => fallback;
  return picomatch([...globs], { dot: true });
}
