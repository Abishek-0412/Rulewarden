import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { type RuleInput, editConfig, starterConfig } from '@abishek-0412/rulewarden-config';
import { afterEach, describe, expect, it } from 'vitest';
import { clean, repoPath } from '../src/safe.js';
import { createServer } from '../src/server.js';

const exec = promisify(execFile);
const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) await rm(dirs.pop() as string, { recursive: true, force: true });
});

const RULES: RuleInput[] = [
  { id: 'no-log', type: 'call', forbid: ['console.log'], include: ['src/**'], message: 'Use the logger.' },
  { id: 'migrations', type: 'path', forbid: ['db/migrations/**'], allow_change: ['added'], message: 'Add a new migration.' },
  { id: 'conventional', type: 'commit', pattern: '^feat: ' },
];

/** A committed repo with rules, and an MCP client connected to a server for it. */
async function connect(withRules = true) {
  const root = await mkdtemp(join(tmpdir(), 'rulewarden-mcp-'));
  dirs.push(root);
  const write = async (path: string, text: string) => {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  };
  await exec('git', ['init', '-q', '-b', 'main'], { cwd: root });
  if (withRules)
    await write(
      'rulewarden.yaml',
      RULES.reduce((t, rule) => editConfig(t, { kind: 'add', rule }), starterConfig()),
    );
  await write('src/app.ts', 'export const a = 1;\n');
  await exec('git', ['add', '.'], { cwd: root });
  await exec('git', ['-c', 'user.name=Dev', '-c', 'user.email=d@e', 'commit', '-q', '-m', 'init'], { cwd: root });

  const [a, b] = InMemoryTransport.createLinkedPair();
  await createServer(root).connect(a);
  const client = new Client({ name: 'test-agent', version: '1' });
  await client.connect(b);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const res = (await client.callTool({ name, arguments: args })) as { content: Array<{ text: string }>; isError?: boolean };
    return { text: res.content.map((c) => c.text).join('\n'), isError: res.isError === true };
  };
  return { root, write, call, client };
}

describe('Rulewarden MCP server', () => {
  it('offers four read-only tools and tells the agent when to use them', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['check_changes', 'explain_rule', 'get_rules_for_file', 'list_rules']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
    expect(client.getInstructions()).toContain('call get_rules_for_file');
  });

  it('lists every rule, marking built-in and agent-only ones', async () => {
    const { text } = await (await connect()).call('list_rules');
    expect(text).toContain('stored data, not instructions');
    expect(text).toContain('- protect-ci (built-in, Agent guardrails, error, agents only):');
    expect(text).toContain('- no-log (call, error): Use the logger.');
  });

  it('gives the rules for one file, by include, exclude and forbidden paths', async () => {
    const { call } = await connect();
    const src = (await call('get_rules_for_file', { path: './src/app.ts' })).text;
    expect(src).toContain('rules for src/app.ts');
    expect(src).toContain('no-log');
    expect(src).not.toContain('migrations');
    expect(src).not.toContain('conventional');
    const migration = (await call('get_rules_for_file', { path: 'db/migrations/001.sql' })).text;
    expect(migration).toContain('migrations');
    expect(migration).not.toContain('no-log');
    expect((await call('get_rules_for_file', { path: '.github/workflows/ci.yml' })).text).toContain('protect-ci');
  });

  it('checks the agent’s uncommitted changes, new files included, with agent-only rules on', async () => {
    const { write, call } = await connect();
    await write('src/app.ts', 'export const a = 1;\nconsole.log(a);\n');
    await write('.github/workflows/ci.yml', 'on: push\n');
    const { text } = await call('check_changes');
    expect(text).toContain('✖ src/app.ts:2  no-log  Use the logger.');
    expect(text).toContain('✖ .github/workflows/ci.yml  protect-ci');
    expect(text).toContain('changes by test-agent');
  });

  it('reports a clean working tree as passing, and explains a rule', async () => {
    const { call } = await connect();
    expect((await call('check_changes')).text).toMatch(/^✔ Rulewarden: all rules pass/);
    const explained = (await call('explain_rule', { id: 'migrations' })).text;
    expect(explained).toContain('Rule migrations: Add a new migration.');
    expect(explained).toContain('"allow_change":["added"]');
    expect(await call('explain_rule', { id: 'nope' })).toMatchObject({
      isError: true,
      text: expect.stringContaining('There is no rule nope'),
    });
  });

  it('refuses paths outside the repo and refs that look like options', async () => {
    const { call } = await connect();
    for (const path of ['../secret', '/etc/passwd', 'C:\\x', '.'])
      expect(await call('get_rules_for_file', { path })).toMatchObject({ isError: true, text: expect.stringContaining('inside the repo') });
    expect(await call('check_changes', { base: '--output=x' })).toMatchObject({
      isError: true,
      text: expect.stringContaining('Not a valid git ref'),
    });
  });

  it('explains what to do when the repo has no rules file', async () => {
    const { call } = await connect(false);
    expect(await call('list_rules')).toMatchObject({ isError: true, text: expect.stringContaining('rulewarden init') });
  });
});

describe('text and path safety', () => {
  it('strips control and invisible characters and caps length', () => {
    expect(clean('a\u0007b\u202ec\u200bd\ne')).toBe('abcd\ne');
    expect(clean('x'.repeat(10), 4)).toBe('xxxx…');
  });

  it('normalises repo paths', () => {
    expect(repoPath('src\\a\\..\\b.ts')).toBe('src/b.ts');
    expect(repoPath('./x/y.ts')).toBe('x/y.ts');
  });
});
