import { describe, expect, it } from 'vitest';
import {
  BUILTIN_IDS,
  ConfigError,
  type RuleInput,
  RECOMMENDED,
  activeRules,
  editConfig,
  listRules,
  parseConfig,
  starterConfig,
} from '../src/index.js';

const own = (yaml: string) => `version: 1\nrules:\n${yaml}`;

describe('built-in rules', () => {
  it('are the six rules that hold for any repo, all valid and on by default', () => {
    expect([...BUILTIN_IDS]).toEqual([
      'no-secrets',
      'no-env-files',
      'no-conflict-markers',
      'protect-agent-rules',
      'protect-ci',
      'no-debugger',
    ]);
    const views = listRules(parseConfig(starterConfig()));
    expect(views.every((v) => v.builtin && v.enabled)).toBe(true);
    expect(views.find((v) => v.id === 'protect-ci')?.rule.applies_to).toBe('agents');
  });

  it('are left out with defaults: none', () => {
    expect(listRules(parseConfig('version: 1\ndefaults: none\n'))).toEqual([]);
  });

  it('can be switched off and on again, keeping comments', () => {
    const start = starterConfig();
    const off = editConfig(start, { kind: 'toggle', id: 'no-debugger', enabled: false });
    expect(parseConfig(off).disabled).toEqual(['no-debugger']);
    expect(off).toContain('# Built-in rules you switched off');
    expect(activeRules(parseConfig(off)).map((r) => r.id)).not.toContain('no-debugger');
    const on = editConfig(off, { kind: 'toggle', id: 'no-debugger', enabled: true });
    expect(parseConfig(on).disabled).toEqual([]);
    expect(editConfig(on, { kind: 'toggle', id: 'no-debugger', enabled: true })).toBe(on);
  });

  it('adds a disabled list when the file has none', () => {
    expect(parseConfig(editConfig('version: 1\n', { kind: 'toggle', id: 'protect-ci', enabled: false })).disabled).toEqual(['protect-ci']);
  });

  it('cannot be edited, removed, or shadowed by an own rule', () => {
    const start = starterConfig();
    expect(() => editConfig(start, { kind: 'remove', id: 'no-secrets' })).toThrow('only be switched on or off');
    expect(() => editConfig(start, { kind: 'update', id: 'no-secrets', rule: { id: 'no-secrets', type: 'call', forbid: ['x'] } })).toThrow(
      'only be switched on or off',
    );
    expect(() => editConfig(start, { kind: 'add', rule: { id: 'no-secrets', type: 'call', forbid: ['x'] } })).toThrow('already exists');
    expect(() => parseConfig(own('  - { id: no-secrets, type: call, forbid: [x] }\n'))).toThrow('belongs to a built-in rule');
  });

  it('refuses unknown ids in disabled, so a typo is caught', () => {
    expect(() => parseConfig('version: 1\ndisabled: [no-secret]\n')).toThrow('disabled: no-secret is not a built-in rule');
  });
});

describe('own rules', () => {
  const start = starterConfig();
  const added = editConfig(start, { kind: 'add', rule: { id: 'no-axios', type: 'import', forbid: ['axios'], message: 'Use fetch.' } });

  it('are added in a short form, after the comments', () => {
    expect(added).toContain('#     message: Use the built-in fetch.');
    expect(added).toMatch(/rules:\n {2}- id: no-axios\n {4}type: import\n {4}message: Use fetch.\n {4}forbid:\n {6}- axios\n$/);
    const view = listRules(parseConfig(added)).at(-1);
    expect(view).toMatchObject({ id: 'no-axios', builtin: false, enabled: true, severity: 'error', title: 'Use fetch.' });
  });

  it('are switched off and on', () => {
    const off = editConfig(added, { kind: 'toggle', id: 'no-axios', enabled: false });
    expect(off).toContain('enabled: false');
    expect(activeRules(parseConfig(off)).map((r) => r.id)).not.toContain('no-axios');
    expect(editConfig(off, { kind: 'toggle', id: 'no-axios', enabled: true })).toBe(added);
  });

  it('are edited, including a rename, and removed', () => {
    const edited = editConfig(added, {
      kind: 'update',
      id: 'no-axios',
      rule: { id: 'no-got', type: 'import', forbid: ['got'], severity: 'warning' },
    });
    expect(parseConfig(edited).rules).toEqual([expect.objectContaining({ id: 'no-got', forbid: ['got'], severity: 'warning' })]);
    expect(parseConfig(editConfig(edited, { kind: 'remove', id: 'no-got' })).rules).toEqual([]);
    expect(() => editConfig(edited, { kind: 'remove', id: 'no-axios' })).toThrow('There is no rule no-axios');
  });

  it('refuses duplicates, unknown types and invalid rules, naming the field', () => {
    expect(() => editConfig(added, { kind: 'add', rule: { id: 'no-axios', type: 'call', forbid: ['x'] } })).toThrow('already exists');
    expect(() => editConfig(start, { kind: 'add', rule: { id: 'Bad Id', type: 'call', forbid: ['x'] } })).toThrow('Rule: id:');
    expect(() => editConfig(start, { kind: 'add', rule: { id: 'x', type: 'filename', pattern: '(' } })).toThrow(
      'pattern: is not a valid regular expression',
    );
    expect(() => editConfig(start, { kind: 'add', rule: { id: 'x', type: 'import' } })).toThrow('needs forbid or require');
    expect(() => editConfig(start, { kind: 'add', rule: { id: 'x', type: 'command', run: 'npm test' } as never })).toThrow(ConfigError);
  });

  it('accepts every rule type', () => {
    const rules = [
      { id: 'a', type: 'path', forbid: ['db/migrations/**'], allow_change: ['added'] },
      { id: 'b', type: 'pattern', regex: ['TODO(?!\\(#\\d+\\))'] },
      { id: 'c', type: 'import', require: ['zod'], include: ['src/routes/**'] },
      { id: 'd', type: 'call', forbid: ['console.log'] },
      { id: 'e', type: 'filename', pattern: '^[a-z0-9-]+\\.ts$' },
      { id: 'f', type: 'pair', when: 'src/**/*.ts', require: '{dir}/{name}.test.ts' },
      { id: 'g', type: 'metric', metric: 'lines', max: 400 },
      { id: 'h', type: 'dependency', deny: ['axios'] },
      { id: 'i', type: 'commit', pattern: '^(feat|fix|docs|chore)(\\(.+\\))?: ' },
    ];
    const text = rules.reduce((t, rule) => editConfig(t, { kind: 'add', rule: rule as RuleInput }), start);
    expect(parseConfig(text).rules.map((r) => r.type)).toEqual([
      'path',
      'pattern',
      'import',
      'call',
      'filename',
      'pair',
      'metric',
      'dependency',
      'commit',
    ]);
  });
});

describe('reading the file', () => {
  it('explains bad files', () => {
    expect(() => parseConfig('version: 2\n')).toThrow('rulewarden.yaml: version:');
    expect(() => parseConfig('version: 1\nversion: 1\n')).toThrow(ConfigError);
    expect(() => parseConfig('version: 1\nextra: true\n')).toThrow('rulewarden.yaml');
    expect(() => parseConfig(own('  - { id: a, type: call, forbid: [x] }\n  - { id: a, type: call, forbid: [y] }\n'))).toThrow(
      'rule a appears twice',
    );
    expect(() => parseConfig('x'.repeat(300_000))).toThrow('larger than 256 KB');
  });

  it('never writes a file it could not read back', () => {
    expect(() => editConfig('version: 1\nrules: oops\n', { kind: 'toggle', id: 'no-secrets', enabled: false })).toThrow(ConfigError);
  });

  it('ships every built-in rule switched on', () => {
    for (const { rule } of RECOMMENDED) expect(rule.enabled).toBe(true);
  });
});
