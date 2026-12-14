import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { editConfig, starterConfig } from '../src/index.js';
import { ConflictError, readConfig, writeConfig } from '../src/node.js';

const dirs: string[] = [];
afterEach(async () => {
  while (dirs.length) await rm(dirs.pop() as string, { recursive: true, force: true });
});
const repo = async () => {
  const d = await mkdtemp(join(tmpdir(), 'rulewarden-'));
  dirs.push(d);
  return d;
};

describe('reading and writing rulewarden.yaml', () => {
  it('creates the file, then saves a change only from the version it was read at', async () => {
    const root = await repo();
    const first = await readConfig(root);
    expect(first).toEqual({ text: null, version: 'none' });
    const v1 = await writeConfig(root, starterConfig(), first.version);

    const read = await readConfig(root);
    expect(read.version).toBe(v1);
    const changed = editConfig(read.text as string, { kind: 'toggle', id: 'no-debugger', enabled: false });
    await writeConfig(root, changed, read.version);
    expect(await readFile(join(root, 'rulewarden.yaml'), 'utf8')).toBe(changed);

    await expect(writeConfig(root, starterConfig(), read.version)).rejects.toThrow(ConflictError);
    expect(await readdir(root)).toEqual(['rulewarden.yaml']);
  });

  it('refuses to write an invalid file', async () => {
    const root = await repo();
    await expect(writeConfig(root, 'version: 9\n', 'none')).rejects.toThrow('rulewarden.yaml: version:');
    await writeFile(join(root, 'rulewarden.yaml'), 'version: 1\n');
    expect((await readConfig(root)).text).toBe('version: 1\n');
  });
});
