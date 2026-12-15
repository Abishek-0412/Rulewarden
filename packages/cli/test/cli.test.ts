import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { EXIT, main } from '../src/main.js';

const exec = promisify(execFile);
const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) await rm(dirs.pop() as string, { recursive: true, force: true });
});

async function repo() {
  const root = await mkdtemp(join(tmpdir(), 'rulewarden-cli-'));
  dirs.push(root);
  const git = (...args: string[]) => exec('git', ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', ...args], { cwd: root });
  const write = async (path: string, text: string) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  };
  await git('init', '-q', '-b', 'main');
  /** Runs a command in memory and captures its output. */
  const run = async (...argv: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await main(argv, { cwd: root, env: {}, out: (t) => out.push(t), err: (t) => err.push(t) });
    return { code, out: out.join('\n'), err: err.join('\n') };
  };
  return { root, git, write, run };
}

describe('rulewarden init and rules', () => {
  it('creates rulewarden.yaml once and lists the built-in rules as on', async () => {
    const { root, run } = await repo();
    expect(await run('init')).toMatchObject({ code: EXIT.ok, out: expect.stringContaining('Created rulewarden.yaml') });
    expect(await readFile(join(root, 'rulewarden.yaml'), 'utf8')).toContain('defaults: recommended');
    expect((await run('init')).out).toBe('rulewarden.yaml already exists.');
    const rules = await run('rules');
    expect(rules.out).toContain('Security\n  ● no-secrets');
    expect(rules.out).toContain('○ max-file-lines');
    expect(rules.out).toContain('14 of 20 rules on');
    const all = await run('rules', 'all-on');
    expect(all.out).toContain('20 of 20 rules on');
    expect(await readFile(join(root, 'rulewarden.yaml'), 'utf8')).toContain('enabled: [ tests-beside-source,');
    expect(await run('rules', 'everything')).toMatchObject({ code: EXIT.failed, err: expect.stringContaining('Unknown option') });
  });

  it('asks for init when there is no file, and explains a folder outside git', async () => {
    const { run } = await repo();
    expect(await run('rules')).toMatchObject({ code: EXIT.failed, err: expect.stringContaining('Run: rulewarden init') });
    const outside = await mkdtemp(join(tmpdir(), 'rulewarden-nogit-'));
    dirs.push(outside);
    const err: string[] = [];
    expect(await main(['check'], { cwd: outside, env: {}, out: () => {}, err: (t) => err.push(t) })).toBe(EXIT.failed);
    expect(err.join()).toContain('not inside a git repository');
  });
});

describe('rulewarden check', () => {
  it('passes clean staged changes and fails broken ones with a readable report', async () => {
    const { git, write, run } = await repo();
    await run('init');
    await write('src/a.ts', 'export const a = 1;\n');
    await git('add', '.');
    expect(await run('check')).toMatchObject({
      code: EXIT.ok,
      out: expect.stringMatching(/^✔ Rulewarden: all rules pass \(9 rules checked\)$/),
    });

    await write('src/a.ts', 'export const a = 1;\ndebugger;\n');
    await write('.env', 'X=1\n');
    await git('add', '.');
    const failed = await run('check', '--staged');
    expect(failed.code).toBe(EXIT.broken);
    expect(failed.out).toBe(
      [
        '✖ .env  no-env-files  Do not commit .env files. Commit a .env.example without real values instead.',
        '✖ src/a.ts:2  no-debugger  Remove the debugger statement.  (debugger;)',
        '',
        'Rulewarden: 2 errors, 0 warnings · 9 rules checked',
        'Fix the errors above, then commit again.',
      ].join('\n'),
    );
  });

  it('still checks a file written by a newer version, and says what it ignored', async () => {
    const { git, write, run } = await repo();
    await write('rulewarden.yaml', 'version: 1\nenabled: [rule-from-later]\n');
    await write('src/a.ts', 'debugger;\n');
    await git('add', '.');
    const result = await run('check');
    expect(result.code).toBe(EXIT.broken);
    expect(result.out).toMatch(/^⚠ rulewarden.yaml: enabled: rule-from-later is not a built-in rule; it is ignored/);
    expect(result.out).toContain('no-debugger');
  });

  it('checks a commit range as JSON, and passes on warnings alone', async () => {
    const { git, write, run } = await repo();
    await write(
      'rulewarden.yaml',
      'version: 1\ndefaults: none\nrules:\n  - { id: small, type: metric, metric: lines, max: 1, severity: warning }\n',
    );
    await git('add', '.');
    await git('commit', '-q', '-m', 'init');
    await git('checkout', '-q', '-b', 'feature');
    await write('big.txt', 'a\nb\n');
    await git('add', '.');
    await git('commit', '-q', '-m', 'big');
    const res = await run('check', '--base', 'main', '--format', 'json');
    expect(res.code).toBe(EXIT.ok);
    expect(JSON.parse(res.out).violations).toEqual([expect.objectContaining({ rule: 'small', file: 'big.txt', severity: 'warning' })]);
  });

  it('refuses bad options', async () => {
    const { run } = await repo();
    expect((await run('check', '--format', 'xml')).err).toContain('--format must be text or json');
    expect((await run('check', '--staged', '--base', 'main')).err).toContain('Use one of');
    expect((await run('check', '--nope')).code).toBe(EXIT.failed);
    expect((await run('nope')).code).toBe(EXIT.failed);
    expect(await run('--help')).toMatchObject({ code: EXIT.ok, out: expect.stringContaining('Usage: rulewarden') });
  });
});

describe('rulewarden hook', () => {
  it('installs an executable pre-commit hook, never over someone else’s, and removes only its own', async () => {
    const { root, run } = await repo();
    const file = join(root, '.git', 'hooks', 'pre-commit');
    expect((await run('hook', 'install')).code).toBe(EXIT.ok);
    expect(await readFile(file, 'utf8')).toContain('rulewarden check --staged');
    if (process.platform !== 'win32') expect((await stat(file)).mode & 0o111).not.toBe(0);
    expect((await run('hook', 'install')).code).toBe(EXIT.ok);
    expect((await run('hook', 'uninstall')).out).toBe('Removed the pre-commit hook.');

    await writeFile(file, '#!/bin/sh\nnpm test\n');
    expect(await run('hook', 'install')).toMatchObject({ code: EXIT.failed, err: expect.stringContaining('already exists') });
    expect((await run('hook', 'uninstall')).out).toBe('No Rulewarden hook is installed.');
    expect(await readFile(file, 'utf8')).toBe('#!/bin/sh\nnpm test\n');
  });

  it('follows core.hooksPath', async () => {
    const { root, git, run } = await repo();
    await git('config', 'core.hooksPath', '.husky');
    await run('hook', 'install');
    expect(await readFile(join(root, '.husky', 'pre-commit'), 'utf8')).toContain('rulewarden');
  });
});
