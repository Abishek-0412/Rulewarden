import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { starterConfig } from '@abishek-0412/rulewarden-config';
import { afterEach, describe, expect, it } from 'vitest';
import { check, collectChanges, detectAgent } from '../src/index.js';

const exec = promisify(execFile);
const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) await rm(dirs.pop() as string, { recursive: true, force: true });
});

/** A throwaway git repo with helpers to write files and run git. */
async function repo() {
  const root = await mkdtemp(join(tmpdir(), 'rulewarden-git-'));
  dirs.push(root);
  const git = async (...args: string[]) =>
    (await exec('git', ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: root }))
      .stdout;
  const write = async (path: string, text: string) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  };
  await git('init', '-q', '-b', 'main');
  await write('rulewarden.yaml', starterConfig());
  await write('src/app.ts', 'export const a = 1;\n');
  await git('add', '.');
  await git('commit', '-q', '-m', 'init');
  return { root, git, write };
}

describe('reading changes from git', () => {
  it('checks staged changes with the built-in rules, before a commit', async () => {
    const { root, git, write } = await repo();
    await write('src/app.ts', 'export const a = 1;\ndebugger;\n');
    await write('.env', 'X=1\n');
    await write('unstaged.ts', 'debugger;\n');
    await git('add', 'src/app.ts', '.env');

    const changes = await collectChanges({ repoRoot: root, scope: { staged: true }, env: {} });
    expect(changes.files.map((f) => [f.path, f.status])).toEqual([
      ['.env', 'added'],
      ['src/app.ts', 'modified'],
    ]);
    expect(await changes.read('src/app.ts')).toContain('debugger');
    expect(await changes.readBefore('src/app.ts')).toBe('export const a = 1;\n');

    const report = await check({ repoRoot: root, scope: { staged: true }, env: {} });
    expect(report.violations.map((v) => [v.rule, v.file, v.line])).toEqual([
      ['no-env-files', '.env', undefined],
      ['no-debugger', 'src/app.ts', 2],
    ]);
  });

  it('checks a commit range and finds the agent from a commit trailer', async () => {
    const { root, git, write } = await repo();
    await git('checkout', '-q', '-b', 'feature');
    await write('.github/workflows/ci.yml', 'on: push\n');
    await git('add', '.');
    await git('commit', '-q', '-m', 'Edit CI\n\nCo-Authored-By: Claude <noreply@anthropic.com>');

    const report = await check({ repoRoot: root, scope: { base: 'main' }, env: {} });
    expect(report.agent).toBe('claude');
    expect(report.violations.map((v) => v.rule)).toEqual(['protect-ci']);
  });

  it('treats a renamed file as renamed and keeps a person’s CI edit allowed', async () => {
    const { root, git, write } = await repo();
    await git('checkout', '-q', '-b', 'feature');
    await git('mv', 'src/app.ts', 'src/main.ts');
    await write('.github/workflows/ci.yml', 'on: push\n');
    await git('add', '.');
    await git('commit', '-q', '-m', 'Rename');
    const changes = await collectChanges({ repoRoot: root, scope: { base: 'main' }, env: {} });
    expect(changes.files.find((f) => f.path === 'src/main.ts')).toMatchObject({ status: 'renamed', from: 'src/app.ts' });
    expect((await check({ repoRoot: root, scope: { base: 'main' }, env: {} })).violations).toEqual([]);
  });

  it('checks the working tree: unstaged edits and new untracked files, but not ignored ones', async () => {
    const { root, write } = await repo();
    await write('.gitignore', 'build/\n');
    await write('src/app.ts', 'export const a = 1;\ndebugger;\n');
    await write('src/new.ts', 'const x = 1;\ndebugger;\n');
    await write('build/out.js', 'debugger;\n');
    const changes = await collectChanges({ repoRoot: root, scope: { working: true }, env: {} });
    expect(changes.files.map((f) => [f.path, f.status]).sort()).toEqual([
      ['.gitignore', 'added'],
      ['src/app.ts', 'modified'],
      ['src/new.ts', 'added'],
    ]);
    const report = await check({ repoRoot: root, scope: { working: true }, env: {} });
    expect(report.violations.map((v) => [v.file, v.line])).toEqual([
      ['src/app.ts', 2],
      ['src/new.ts', 2],
    ]);
  });

  it('checks staged files in a repo with no commits yet', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rulewarden-fresh-'));
    dirs.push(root);
    await exec('git', ['init', '-q'], { cwd: root });
    await writeFile(join(root, 'rulewarden.yaml'), starterConfig());
    await writeFile(join(root, '.env'), 'X=1\n');
    await exec('git', ['add', '.'], { cwd: root });
    expect((await check({ repoRoot: root, scope: { staged: true }, env: {} })).violations.map((v) => v.rule)).toEqual(['no-env-files']);
  });

  it('refuses a ref that git could read as an option', async () => {
    const { root } = await repo();
    await expect(check({ repoRoot: root, scope: { base: '--output=/tmp/x' }, env: {} })).rejects.toThrow('Not a valid git ref');
  });

  it('asks for rulewarden init when the repo has no rules file', async () => {
    const { root, git } = await repo();
    await git('rm', '-q', 'rulewarden.yaml');
    await git('commit', '-q', '-m', 'remove');
    await expect(check({ repoRoot: root, scope: { staged: true }, env: {} })).rejects.toThrow('rulewarden init');
  });
});

describe('agent detection', () => {
  const commit = (message: string, author = 'Dev') => ({ sha: 's', author, email: 'e', message });

  it('uses the environment, then trailers and authors, then the branch', () => {
    expect(detectAgent({ commits: [], env: { CLAUDECODE: '1' } })).toBe('claude');
    expect(detectAgent({ commits: [], env: { RULEWARDEN_AGENT: 'my-bot' } })).toBe('my-bot');
    expect(detectAgent({ commits: [commit('x\n\nCo-authored-by: Cursor Agent <a@b>')] })).toBe('cursor');
    expect(detectAgent({ commits: [commit('x', 'Copilot')] })).toBe('copilot');
    expect(detectAgent({ commits: [commit('x', 'Dev (aider)')] })).toBe('aider');
    expect(detectAgent({ commits: [commit('x')], branch: 'codex/fix-login' })).toBe('codex');
    expect(detectAgent({ commits: [commit('mentions claude in the body')], branch: 'main' })).toBeUndefined();
  });
});
