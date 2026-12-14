import type { AddedLine, FileStatus } from './types.js';

export interface NameStatus {
  path: string;
  status: FileStatus;
  from?: string;
}

const STATUS: Record<string, FileStatus> = { A: 'added', C: 'added', M: 'modified', T: 'modified', D: 'deleted', R: 'renamed' };

/** Parses `git diff --name-status -z`: status, path, and for renames and copies the old path first. */
export function parseNameStatus(out: string): NameStatus[] {
  const parts = out.split('\0').filter((p) => p !== '');
  const files: NameStatus[] = [];
  for (let i = 0; i < parts.length; ) {
    const code = (parts[i++] as string)[0] as string;
    const status = STATUS[code] ?? 'modified';
    if (code === 'R' || code === 'C') {
      const from = parts[i++] as string;
      files.push({ path: parts[i++] as string, status, ...(code === 'R' && { from }) });
    } else files.push({ path: parts[i++] as string, status });
  }
  return files;
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

/** Parses `git diff -U0 --no-prefix` into the added lines of each file, with their new line numbers. */
export function parseAddedLines(out: string): Map<string, AddedLine[]> {
  const added = new Map<string, AddedLine[]>();
  let file: AddedLine[] | null = null;
  let line = 0;
  let left = 0;
  for (const raw of out.split('\n')) {
    if (left > 0 && (raw.startsWith('+') || raw.startsWith('-'))) {
      if (raw.startsWith('+')) {
        file?.push({ line: line++, text: raw.slice(1) });
        left--;
      }
      continue;
    }
    const hunk = HUNK.exec(raw);
    if (hunk) {
      line = Number(hunk[1]);
      left = hunk[2] === undefined ? 1 : Number(hunk[2]);
    } else if (raw.startsWith('+++ ')) {
      const path = raw.slice(4);
      file = path === '/dev/null' ? null : (added.get(path) ?? []);
      if (file) added.set(path, file);
    }
  }
  return added;
}
