import { type RuleInput, editConfig, parseConfig, starterConfig } from '@abishek-0412/rulewarden-config';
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
    expect(human.skipped.map((s) => s.rule)).toEqual(expect.arrayContaining(['protect-agent-rules', 'protect-ci']));
    const agent = await runChecks(config, changes(files, { agent: 'claude' }));
    expect(ids(agent).sort()).toEqual(['protect-agent-rules', 'protect-agent-rules', 'protect-agent-rules', 'protect-ci']);
    expect(agent.agent).toBe('claude');
  });

  it('let agents add migrations and tests, but not edit migrations, delete or skip tests', async () => {
    const files = [
      file('db/migrations/002_add.sql', 'added'),
      file('db/migrations/001_init.sql', 'modified'),
      file('drizzle/migrations/meta/_journal.json', 'modified'),
      file('src/cart.test.ts', 'deleted'),
      file('src/new.test.ts', 'added', ["it.skip('works', () => {});", "test('ok', () => {});"]),
      file('tests/test_cart.py', 'modified', ['@pytest.mark.skip(reason="flaky")']),
    ];
    const agent = await runChecks(config, changes(files, { agent: 'claude' }));
    expect(agent.violations.map((v) => `${v.rule} ${v.file}`).sort()).toEqual([
      'agents-keep-migrations db/migrations/001_init.sql',
      'agents-keep-test-files src/cart.test.ts',
      'agents-no-skipped-tests src/new.test.ts',
      'agents-no-skipped-tests tests/test_cart.py',
    ]);
    expect((await runChecks(config, changes(files))).violations).toEqual([]);
  });

  it('catch focused tests only in test files, and not model.fit()', async () => {
    const report = await runChecks(
      config,
      changes([
        file('src/a.test.ts', 'modified', ["describe.only('a', () => {});", "fit('b', () => {});", 'model.fit(data);']),
        file('src/train.ts', 'modified', ['fit(data);']),
      ]),
    );
    expect(report.violations.map((v) => `${v.rule}:${v.line}`)).toEqual(['no-focused-tests:1', 'no-focused-tests:2']);
  });

  it('warn, without failing, on console.log, @ts-ignore, raw HTML and TODOs without a ticket', async () => {
    const code = [
      "console.log('x');",
      '// @ts-ignore',
      'el.innerHTML = html;',
      '<div dangerouslySetInnerHTML={{ __html: h }} />',
      '// TODO tidy this',
      '// TODO(ABC-123) tidy this',
      '// TODO: see #42',
      'if (el.innerHTML === old) {}',
    ];
    const report = await runChecks(
      config,
      changes([file('src/a.tsx', 'modified', code), file('scripts/build.ts', 'modified', ["console.log('built');"])], {
        now: { 'src/a.tsx': code.join('\n'), 'scripts/build.ts': "console.log('built');" },
      }),
    );
    expect(report.violations.map((v) => `${v.rule}:${v.line}:${v.severity}`).sort()).toEqual([
      'no-console-log:1:warning',
      'no-ts-ignore:2:warning',
      'no-unsafe-html:3:warning',
      'no-unsafe-html:4:warning',
      'todo-needs-ticket:5:warning',
    ]);
    expect(report.violations.some((v) => v.severity === 'error')).toBe(false);
  });

  it('switched on, check file size, test pairs and ticket ids', async () => {
    const all = parseConfig(editConfig(starterConfig(), { kind: 'all-on' }));
    const long = 'x\n'.repeat(301);
    const report = await runChecks(
      all,
      changes([file('src/big.ts', 'modified', ['x'])], {
        now: { 'src/big.ts': long },
        commits: [{ sha: 'abc', message: 'tidy things', author: 'Dev', email: 'dev@example.com' }],
      }),
    );
    expect(ids(report).sort()).toEqual(['changelog-with-source', 'commit-names-ticket', 'max-file-lines', 'tests-beside-source']);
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

  it('metric: counts lines of touched files', async () => {
    const config = withRules({ id: 'size', type: 'metric', metric: 'lines', max: 2 });
    const report = await runChecks(
      config,
      changes([file('big.ts'), file('small.ts'), file('gone.ts', 'deleted')], { now: { 'big.ts': 'a\nb\nc\n', 'small.ts': 'a\nb\n' } }),
    );
    expect(report.violations.map((v) => v.message)).toEqual(['big.ts has 3 lines (max 2)']);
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
});
