import { basename } from 'node:path/posix';
import type { Checker } from '../types.js';
import { violation } from '../violation.js';

/** New or renamed files whose name does not match the pattern. */
export const checkFilename: Checker<'filename'> = (rule, { files }) => {
  const pattern = new RegExp(rule.pattern, 'u');
  return files
    .filter((f) => (f.status === 'added' || f.status === 'renamed') && !pattern.test(basename(f.path)))
    .map((f) => violation(rule, `${basename(f.path)} does not match ${rule.pattern}`, { file: f.path }));
};
