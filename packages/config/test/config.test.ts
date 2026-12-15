import { describe, expect, it } from 'vitest';
import {
  BUILTIN_IDS,
  CATEGORIES,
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
  it('each have a category; the ones that depend on the project are off by default', () => {
    const views = listRules(parseConfig(starterConfig()));
    expect(views).toHaveLength(BUILTIN_IDS.size);
    expect(views.every((v) => v.builtin && v.category && CATEGORIES.includes(v.category))).toBe(true);
    expect(views.filter((v) => !v.enabled).map((v) => v.id)).toEqual([
      'tests-beside-source',
      'max-file-lines',
      'max-component-lines',
      'max-function-complexity',
      'commit-names-ticket',
      'changelog-with-source',
    ]);
    expect(views.find((v) => v.id === 'protect-ci')?.rule.applies_to).toBe('agents');
  });

  it('keep the ids of the first release, and never reuse ids from the README examples', () => {
    for (const id of ['no-secrets', 'no-env-files', 'no-conflict-markers', 'protect-agent-rules', 'protect-ci', 'no-debugger'])
      expect(BUILTIN_IDS).toContain(id);
    for (const id of ['no-console', 'tests', 'migrations', 'small-files', 'commit-style', 'no-axios'])
      expect(BUILTIN_IDS).not.toContain(id);
  });

  it('switch an off-by-default rule on in enabled, and off again without leaving an empty list', () => {
    const on = editConfig(starterConfig(), { kind: 'toggle', id: 'max-file-lines', enabled: true });
    expect(parseConfig(on).enabled).toEqual(['max-file-lines']);
    expect(listRules(parseConfig(on)).find((v) => v.id === 'max-file-lines')?.enabled).toBe(true);
    const off = editConfig(on, { kind: 'toggle', id: 'max-file-lines', enabled: false });
    expect(off).not.toContain('enabled:');
    expect(parseConfig(off).disabled).toEqual([]);
  });

  it('are all switched on, with the repo’s own rules, in one change', () => {
    let text = editConfig(starterConfig(), { kind: 'toggle', id: 'no-debugger', enabled: false });
    text = editConfig(text, { kind: 'add', rule: { id: 'no-log', type: 'call', forbid: ['log'], enabled: false } });
    const all = parseConfig(editConfig(text, { kind: 'all-on' }));
    expect(listRules(all).every((v) => v.enabled)).toBe(true);
    expect(all.disabled).toEqual([]);
  });

  it('ignore, and report, a setting or built-in id from a newer version, so older hooks keep working', () => {
    const config = parseConfig('version: 1\nenabled: [rule-from-later]\nsettings: {}\n');
    expect(config.notices).toEqual([
      'rulewarden.yaml: settings is not a setting; it is ignored; a newer version of Rulewarden may have written it',
      'rulewarden.yaml: enabled: rule-from-later is not a built-in rule; it is ignored; a newer version of Rulewarden may have written it',
    ]);
    expect(listRules(config).every((v) => v.id !== 'rule-from-later')).toBe(true);
    expect(parseConfig(starterConfig()).notices).toBeUndefined();
    expect(editConfig('version: 1\nsettings: {}\n', { kind: 'toggle', id: 'no-debugger', enabled: false })).toContain('settings: {}');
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

  it('reports an unknown id in disabled, so a typo is seen, and keeps the real rule on', () => {
    const config = parseConfig('version: 1\ndisabled: [no-secret]\n');
    expect(config.notices?.[0]).toContain('disabled: no-secret is not a built-in rule');
    expect(listRules(config).find((v) => v.id === 'no-secrets')?.enabled).toBe(true);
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
    expect(parseConfig('version: 1\nextra: true\n').notices?.[0]).toContain('extra is not a setting');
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
