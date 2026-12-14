import { git } from './exec.js';
import type { FileChange } from './types.js';

const MAX_SIZE = 1024 * 1024;

/** New files git does not track yet (respecting .gitignore), every line counted as added. */
export async function untrackedFiles(cwd: string, read: (path: string) => Promise<string | null>): Promise<FileChange[]> {
  const paths = (await git(cwd, ['ls-files', '--others', '--exclude-standard', '-z'])).split('\0').filter(Boolean);
  return Promise.all(
    paths.map(async (path): Promise<FileChange> => {
      const text = await read(path);
      const lines = text === null || text.length > MAX_SIZE || text.includes('\0') ? [] : text.split('\n');
      return { path, status: 'added', added: lines.map((t, i) => ({ line: i + 1, text: t })) };
    }),
  );
}
