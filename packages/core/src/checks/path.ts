import { matcher } from '../glob.js';
import type { Checker } from '../types.js';
import { violation } from '../violation.js';

/** Changes to forbidden files, except the kinds of change the rule allows. */
export const checkPath: Checker<'path'> = (rule, { files }) => {
  const forbidden = matcher(rule.forbid, false);
  const allowed = new Set(rule.allow_change ?? []);
  return files
    .filter((f) => !allowed.has(f.status) && (forbidden(f.path) || (f.from !== undefined && forbidden(f.from))))
    .map((f) => violation(rule, `${f.path} must not be ${f.status}`, { file: f.path }));
};
