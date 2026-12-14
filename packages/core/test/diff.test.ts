import { describe, expect, it } from 'vitest';
import { parseAddedLines, parseNameStatus } from '../src/index.js';

describe('git diff parsing', () => {
  it('reads statuses, including renames with the old path', () => {
    const out = ['A', 'new.ts', 'M', 'src/a.ts', 'D', 'old.ts', 'R087', 'src/b.ts', 'src/c.ts', 'C100', 'x.ts', 'y.ts', ''].join('\0');
    expect(parseNameStatus(out)).toEqual([
      { path: 'new.ts', status: 'added' },
      { path: 'src/a.ts', status: 'modified' },
      { path: 'old.ts', status: 'deleted' },
      { path: 'src/c.ts', status: 'renamed', from: 'src/b.ts' },
      { path: 'y.ts', status: 'added' },
    ]);
  });

  it('reads added lines with their new line numbers, even lines that look like headers', () => {
    const out = [
      'diff --git src/a.ts src/a.ts',
      '--- src/a.ts',
      '+++ src/a.ts',
      '@@ -2,0 +3,2 @@',
      '+const a = 1;',
      '+++ not a header',
      '@@ -9 +10 @@',
      '-old',
      '+new',
      '\\ No newline at end of file',
      'diff --git gone.ts gone.ts',
      '--- gone.ts',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-bye',
    ].join('\n');
    expect(parseAddedLines(out)).toEqual(
      new Map([
        [
          'src/a.ts',
          [
            { line: 3, text: 'const a = 1;' },
            { line: 4, text: '++ not a header' },
            { line: 10, text: 'new' },
          ],
        ],
      ]),
    );
  });
});
