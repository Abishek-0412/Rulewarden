import type { Checker } from '../types.js';
import { excerpt, violation } from '../violation.js';

/** Commit messages whose first line does not match the pattern. */
export const checkCommit: Checker<'commit'> = (rule, { changes }) => {
  const pattern = new RegExp(rule.pattern, 'u');
  return changes.commits
    .map((c) => ({ c, subject: c.message.split('\n')[0] ?? '' }))
    .filter(({ subject }) => !pattern.test(subject))
    .map(({ c, subject }) =>
      violation(rule, 'Commit message does not follow the required format', { commit: c.sha, excerpt: excerpt(subject) }),
    );
};
