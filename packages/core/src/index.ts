import { ConfigError, parseConfig } from '@abishek-0412/rulewarden-config';
import { readConfig } from '@abishek-0412/rulewarden-config/node';
import { type CollectOptions, collectChanges } from './git.js';
import { type Report, runChecks } from './run.js';

export { detectAgent } from './attribution.js';
export { CHECKERS } from './checks/index.js';
export { parseAddedLines, parseNameStatus } from './diff.js';
export { formatJson, formatText } from './format.js';
export { matcher } from './glob.js';
export { type CollectOptions, type Scope, collectChanges } from './git.js';
export { type Report, runChecks } from './run.js';
export type { AddedLine, ChangeSet, Commit, FileChange, FileStatus, Violation } from './types.js';

/** Reads the repo's rulewarden.yaml, collects the changes in scope and checks them. */
export async function check(options: CollectOptions): Promise<Report> {
  const { text } = await readConfig(options.repoRoot);
  if (text === null) throw new ConfigError('This repo has no rulewarden.yaml yet. Run: rulewarden init');
  return runChecks(parseConfig(text), await collectChanges(options));
}
