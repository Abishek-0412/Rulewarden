import type { Rule } from '@rulewarden/config';
import type { Checker } from '../types.js';
import { checkCommit } from './commit.js';
import { checkDependency } from './dependency.js';
import { checkFilename } from './filename.js';
import { checkMetric } from './metric.js';
import { checkPair } from './pair.js';
import { checkPath } from './path.js';
import { checkPattern } from './pattern.js';

/** One checker per rule type. A new rule type only adds an entry here. */
export const CHECKERS: { [T in Rule['type']]?: Checker<T> } = {
  path: checkPath,
  pattern: checkPattern,
  filename: checkFilename,
  pair: checkPair,
  metric: checkMetric,
  commit: checkCommit,
  dependency: checkDependency,
};

/** Why a rule cannot be checked yet, or undefined when it can. */
export function unsupported(rule: Rule): string | undefined {
  if (!CHECKERS[rule.type]) return `${rule.type} rules need code analysis, which is not available yet`;
  if (rule.type === 'metric' && rule.metric === 'complexity') return 'complexity needs code analysis, which is not available yet';
  return undefined;
}
