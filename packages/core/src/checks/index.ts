import type { Rule } from '@abishek-0412/rulewarden-config';
import type { Checker } from '../types.js';
import { checkCall } from './call.js';
import { checkCommit } from './commit.js';
import { checkDependency } from './dependency.js';
import { checkFilename } from './filename.js';
import { checkImport } from './import.js';
import { checkMetric } from './metric.js';
import { checkPair } from './pair.js';
import { checkPath } from './path.js';
import { checkPattern } from './pattern.js';

/** One checker per rule type. A new rule type only adds an entry here. */
export const CHECKERS: { [T in Rule['type']]: Checker<T> } = {
  path: checkPath,
  pattern: checkPattern,
  import: checkImport,
  call: checkCall,
  filename: checkFilename,
  pair: checkPair,
  metric: checkMetric,
  dependency: checkDependency,
  commit: checkCommit,
};
