import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/** Runs git in a folder with an argument list (never a shell). */
export const git = async (cwd: string, args: string[]) => (await exec('git', args, { cwd, encoding: 'utf8' })).stdout.trim();

/** The top folder of the git repo containing `cwd`. */
export async function repoRoot(cwd: string): Promise<string> {
  try {
    return await git(cwd, ['rev-parse', '--show-toplevel']);
  } catch {
    throw new Error('This folder is not inside a git repository.');
  }
}
