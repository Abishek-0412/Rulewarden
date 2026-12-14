import { type RuleInput, editConfig, parseConfig, starterConfig } from '@rulewarden/config';
import { describe, expect, it } from 'vitest';
import { type ChangeSet, type FileChange, runChecks } from '../src/index.js';

const GITHUB_TOKEN = `ghp_${'a1B2'.repeat(9)}`;

/** A change set held in memory: files after (`now`) and before (`was`) the change. */
function changes(files: FileChange[], extra: Partial<ChangeSet> & { now?: Record<string, string>; was?: Record<string, string> } = {}) {
  const { now = {}, was = {}, ...rest } = extra;
  return {
    files,
    commits: [],
    read: async (p: string) => now[p] ?? null,
    readBefore: async (p: string) => was[p] ?? null,
    ...rest,
  } satisfies ChangeSet;
}
const file = (path: string, status: FileChange['status'] = 'modified', lines: string[] = []): FileChange => ({
  path,
  status,
  added: lines.map((text, i) => ({ line: i + 1, text })),
});
const withRules = (...rules: RuleInput[]) =>
  parseConfig(rules.reduce((t, rule) => editConfig(t, { kind: 'add', rule }), 'version: 1\ndefaults: none\n'));
const ids = (r: { violations: Array<{ rule: string }> }) => r.violations.map((v) => v.rule);

describe('built-in rules', () => {
  const config = parseConfig(starterConfig());

  it('catch a secret (shown redacted), a .env file, conflict markers and debugger', async () => {
    const report = await runChecks(
      config,
      changes([
        file('src/a.ts', 'modified', [`const t = "${GITHUB_TOKEN}";`, 'debugger;']),
        file('.env', 'added'),
        file('config/.env.local', 'added'),
        file('.env.example', 'added'),
        file('README.md', 'modified', ['<<<<<<< HEAD', '=======', '>>>>>>> main']),
        file('notes.md', 'modified', ['debugger;']),
      ]),
    );
    expect(report.violations.map((v) => [v.rule, v.file, v.line])).toEqual([
      ['no-env-files', '.env', undefined],
      ['no-conflict-markers', 'README.md', 1],
      ['no-conflict-markers', 'README.md', 3],
      ['no-env-files', 'config/.env.local', undefined],
      ['no-secrets', 'src/a.ts', 1],
      ['no-debugger', 'src/a.ts', 2],
    ]);
    expect(report.violations.find((v) => v.rule === 'no-secrets')?.excerpt).toBe('ghp_…');
    expect(JSON.stringify(report)).not.toContain(GITHUB_TOKEN);
  });

  it('let people edit CI and rule files, but not agents', async () => {
    const files = [file('.github/workflows/ci.yml'), file('AGENTS.md'), file('docs/CLAUDE.md'), file('rulewarden.yaml')];
    const human = await runChecks(config, changes(files));
    expect(human.violations).toEqual([]);
    expect(human.skipped.map((s) => s.rule)).toEqual(['protect-agent-rules', 'protect-ci']);
    const agent = await runChecks(config, changes(files, { agent: 'claude' }));
    expect(ids(agent).sort()).toEqual(['protect-agent-rules', 'protect-agent-rules', 'protect-agent-rules', 'protect-ci']);
    expect(agent.agent).toBe('claude');
  });

  it('skip a switched-off rule', async () => {
    const off = parseConfig(editConfig(starterConfig(), { kind: 'toggle', id: 'no-debugger', enabled: false }));
    const report = await runChecks(off, changes([file('a.ts', 'modified', ['debugger'])]));
    expect(report.violations).toEqual([]);
    expect(report.checked).not.toContain('no-debugger');
  });
});

describe('own rules', () => {
  it('path: allows only the kinds of change listed', async () => {
    const config = withRules({ id: 'migrations', type: 'path', forbid: ['db/migrations/**'], allow_change: ['added'] });
    const files = [
      file('db/migrations/001.sql', 'modified'),
      file('db/migrations/002.sql', 'added'),
      file('db/migrations/x.sql', 'renamed'),
    ];
    files[2] = { ...(files[2] as FileChange), from: 'db/migrations/003.sql' };
    expect((await runChecks(config, changes(files))).violations.map((v) => v.file)).toEqual([
      'db/migrations/001.sql',
      'db/migrations/x.sql',
    ]);
  });

  it('pattern: uses the rule message, include and exclude', async () => {
    const config = withRules({
      id: 'todo',
      type: 'pattern',
      regex: ['TODO(?!\\(#\\d+\\))'],
      include: ['src/**'],
      exclude: ['src/gen/**'],
      message: 'Link a ticket',
    });
    const report = await runChecks(
      config,
      changes([
        file('src/a.ts', 'modified', ['// TODO fix', '// TODO(#12) ok']),
        file('src/gen/b.ts', 'added', ['// TODO']),
        file('x.ts', 'added', ['// TODO']),
      ]),
    );
    expect(report.violations).toEqual([
      { rule: 'todo', severity: 'error', message: 'Link a ticket', file: 'src/a.ts', line: 1, excerpt: 'TODO' },
    ]);
  });

  it('filename: checks only new and renamed files', async () => {
    const config = withRules({ id: 'kebab', type: 'filename', pattern: '^[a-z0-9-]+\\.ts$', severity: 'warning' });
    const report = await runChecks(
      config,
      changes([file('src/MyFile.ts', 'added'), file('src/OldName.ts', 'modified'), file('src/ok-file.ts', 'added')]),
    );
    expect(report.violations).toEqual([expect.objectContaining({ file: 'src/MyFile.ts', severity: 'warning' })]);
  });

  it('pair: wants the test file changed with the source', async () => {
    const config = withRules({
      id: 'tests',
      type: 'pair',
      when: 'src/**/*.ts',
      require: '{dir}/{name}.test.ts',
      exclude: ['**/*.test.ts'],
    });
    const report = await runChecks(
      config,
      changes([file('src/a.ts'), file('src/a.test.ts'), file('src/b.ts'), file('src/c.ts', 'deleted')]),
    );
    expect(report.violations.map((v) => v.message)).toEqual(['src/b.ts changed but src/b.test.ts did not']);
  });

  it('metric: counts lines of touched files; complexity waits for code analysis', async () => {
    const config = withRules(
      { id: 'size', type: 'metric', metric: 'lines', max: 2 },
      { id: 'cx', type: 'metric', metric: 'complexity', max: 10 },
    );
    const report = await runChecks(
      config,
      changes([file('big.ts'), file('small.ts')], { now: { 'big.ts': 'a\nb\nc\n', 'small.ts': 'a\nb\n' } }),
    );
    expect(report.violations.map((v) => v.message)).toEqual(['big.ts has 3 lines (max 2)']);
    expect(report.skipped).toEqual([{ rule: 'cx', reason: 'complexity needs code analysis, which is not available yet' }]);
  });

  it('commit: checks each commit subject', async () => {
    const config = withRules({ id: 'conventional', type: 'commit', pattern: '^(feat|fix|docs|chore)(\\(.+\\))?: ' });
    const commits = [
      { sha: 'a1', author: 'A', email: 'a@x', message: 'feat: add login\n\nbody' },
      { sha: 'b2', author: 'A', email: 'a@x', message: 'fixed stuff' },
    ];
    expect((await runChecks(config, changes([], { commits }))).violations).toEqual([
      expect.objectContaining({ commit: 'b2', excerpt: 'fixed stuff' }),
    ]);
  });

  it('dependency: flags only newly added packages against deny and allow lists', async () => {
    const config = withRules(
      { id: 'deny', type: 'dependency', deny: ['axios'] },
      { id: 'allow', type: 'dependency', allow: ['zod', 'axios', 'react'] },
    );
    const was = { 'package.json': JSON.stringify({ dependencies: { react: '1' } }) };
    const now = { 'package.json': JSON.stringify({ dependencies: { react: '1', axios: '1' }, devDependencies: { leftpad: '1' } }) };
    const report = await runChecks(config, changes([file('package.json')], { now, was }));
    expect(report.violations.map((v) => [v.rule, v.excerpt])).toEqual([
      ['deny', 'axios'],
      ['allow', 'leftpad'],
    ]);
  });

  it('import and call rules wait for code analysis', async () => {
    const config = withRules({ id: 'no-axios', type: 'import', forbid: ['axios'] });
    expect((await runChecks(config, changes([]))).skipped).toEqual([
      { rule: 'no-axios', reason: 'import rules need code analysis, which is not available yet' },
    ]);
  });
});
