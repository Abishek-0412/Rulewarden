import { createHash } from 'node:crypto';
import { open, readFile, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ConflictError } from './errors.js';
import { parseConfig } from './parse.js';
import { CONFIG_FILE } from './schema.js';

/** Changes whenever the file's text changes; `none` when there is no file. */
export const versionOf = (text: string | null) => (text === null ? 'none' : createHash('sha256').update(text).digest('base64url'));

export interface ReadResult {
  /** The file's text, or null when the repo has no rulewarden.yaml yet. */
  text: string | null;
  version: string;
}

export const configPath = (repoRoot: string) => join(repoRoot, CONFIG_FILE);

export async function readConfig(repoRoot: string): Promise<ReadResult> {
  try {
    const text = await readFile(configPath(repoRoot), 'utf8');
    return { text, version: versionOf(text) };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { text: null, version: versionOf(null) };
    throw e;
  }
}

/**
 * Checks `text`, then writes it if the file is still at `version`
 * (temp file, fsync, rename, so a crash never leaves half a file).
 * Returns the new version.
 */
export async function writeConfig(repoRoot: string, text: string, version: string): Promise<string> {
  parseConfig(text);
  const file = configPath(repoRoot);
  if ((await readConfig(repoRoot)).version !== version) throw new ConflictError(`${CONFIG_FILE} changed since it was read`);
  const mode = await stat(file).then(
    (s) => s.mode & 0o777,
    () => 0o644,
  );
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const handle = await open(tmp, 'wx', mode);
  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } catch (e) {
    await handle.close();
    await rm(tmp, { force: true });
    throw e;
  }
  await handle.close();
  await rename(tmp, file);
  return versionOf(text);
}

export { ConflictError };
