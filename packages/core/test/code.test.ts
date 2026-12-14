import { type RuleInput, editConfig, parseConfig } from '@abishek-0412/rulewarden-config';
import { describe, expect, it } from 'vitest';
import { type ChangeSet, type FileChange, runChecks } from '../src/index.js';

/** One changed code file; `added` lists the new line numbers (default: every line). */
function code(path: string, text: string, added?: number[]): { file: FileChange; text: string } {
  const lines = text.split('\n');
  const numbers = added ?? lines.map((_, i) => i + 1);
  return { file: { path, status: 'modified', added: numbers.map((line) => ({ line, text: lines[line - 1] ?? '' })) }, text };
}

function run(rule: RuleInput, ...files: Array<{ file: FileChange; text: string }>) {
  const config = parseConfig(editConfig('version: 1\ndefaults: none\n', { kind: 'add', rule }));
  const now = Object.fromEntries(files.map((f) => [f.file.path, f.text]));
  const changes: ChangeSet = {
    files: files.map((f) => f.file),
    commits: [],
    read: async (p) => now[p] ?? null,
    readBefore: async () => null,
  };
  return runChecks(config, changes);
}
const where = (r: Awaited<ReturnType<typeof run>>) => r.violations.map((v) => [v.file, v.line, v.excerpt]);

describe('import rules', () => {
  const src = [
    "import axios from 'axios';",
    "import { get } from 'axios/lib/core';",
    "const got = require('got');",
    "const lazy = await import('axios');",
    "export * from 'axios-retry';",
    "import { z } from 'zod';",
  ].join('\n');

  it('flag every way of loading a forbidden package on added lines, but not look-alike names', async () => {
    const report = await run({ id: 'no-axios', type: 'import', forbid: ['axios', 'got'] }, code('src/a.ts', src));
    expect(where(report)).toEqual([
      ['src/a.ts', 1, 'axios'],
      ['src/a.ts', 2, 'axios/lib/core'],
      ['src/a.ts', 3, 'got'],
      ['src/a.ts', 4, 'axios'],
    ]);
  });

  it('ignore imports that were already there', async () => {
    expect((await run({ id: 'no-axios', type: 'import', forbid: ['axios'] }, code('src/a.ts', src, [6]))).violations).toEqual([]);
  });

  it('require a package in each matching file', async () => {
    const rule: RuleInput = { id: 'zod', type: 'import', require: ['zod'], include: ['src/routes/**'] };
    const report = await run(rule, code('src/routes/a.ts', src), code('src/routes/b.ts', 'export const b = 1;'), code('src/lib/c.ts', 'x'));
    expect(report.violations.map((v) => v.message)).toEqual(['src/routes/b.ts must import zod']);
  });
});

describe('call rules', () => {
  it('flag forbidden calls on added lines in JS, TS and TSX, and skip other files', async () => {
    const report = await run(
      { id: 'no-log', type: 'call', forbid: ['console.log', 'eval'] },
      code('src/a.ts', 'const x: number = 1;\nconsole.log(x);\nconsole.info(x);\nlogger.console.log(x);'),
      code('src/b.tsx', 'export const B = () => <div onClick={() => eval("1")} />;'),
      code('src/old.js', 'console.log(1);\nconst y = 2;', [2]),
      code('notes.md', 'console.log(1)'),
    );
    expect(where(report)).toEqual([
      ['src/a.ts', 2, 'console.log'],
      ['src/b.tsx', 1, 'eval'],
    ]);
  });

  it('skip a file that does not parse instead of failing the check', async () => {
    expect(
      (await run({ id: 'no-log', type: 'call', forbid: ['console.log'] }, code('src/a.ts', 'console.log(1); )))'))).violations,
    ).toEqual([]);
  });
});

describe('complexity rules', () => {
  const src = [
    'function simple(a) { return a; }',
    'function busy(a, b) {',
    '  if (a) return 1;',
    '  for (const x of b) { if (x && a) continue; }',
    '  const f = () => (a ? 1 : 2);',
    '  return a ?? b;',
    '}',
  ].join('\n');

  it('report touched functions over the limit, counting nested functions on their own', async () => {
    const report = await run({ id: 'cx', type: 'metric', metric: 'complexity', max: 3 }, code('src/a.js', src, [3]));
    expect(report.violations.map((v) => [v.line, v.message])).toEqual([[2, 'busy has complexity 6 (max 3)']]);
  });

  it('leave untouched functions alone', async () => {
    expect((await run({ id: 'cx', type: 'metric', metric: 'complexity', max: 3 }, code('src/a.js', src, [1]))).violations).toEqual([]);
  });
});
