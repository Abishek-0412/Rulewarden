#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server.js';

/** The repo to serve: --repo, else the git repo around the folder the agent started us in. */
async function repoRoot(): Promise<string> {
  const { values } = parseArgs({ options: { repo: { type: 'string' } }, strict: true });
  const dir = resolve(values.repo ?? process.cwd());
  const { stdout } = await promisify(execFile)('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8' });
  return stdout.trim();
}

try {
  // stdout carries the protocol; anything for people goes to stderr.
  await createServer(await repoRoot()).connect(new StdioServerTransport());
} catch (e) {
  process.stderr.write(`rulewarden-mcp: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 2;
}
