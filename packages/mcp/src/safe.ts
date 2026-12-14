import { posix } from 'node:path';

const MAX_TEXT = 2000;

/** Removes control and invisible characters and caps length: rule text is data from the repo, never instructions. */
export function clean(text: string, max = MAX_TEXT): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: removing control characters is the point
  const plain = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁠-⁤﻿]/g, '');
  return plain.length > max ? `${plain.slice(0, max)}…` : plain;
}

/** A repo-relative path with forward slashes; refuses absolute paths and anything leaving the repo. */
export function repoPath(input: string): string {
  const path = posix.normalize(input.replaceAll('\\', '/')).replace(/^\.\//, '');
  if (path.startsWith('/') || /^[a-z]:/i.test(path) || path === '..' || path.startsWith('../') || path === '.' || path === '') {
    throw new Error('Give a path inside the repo, relative to its root, e.g. src/app.ts');
  }
  return path;
}
