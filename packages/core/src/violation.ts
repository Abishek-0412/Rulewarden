import type { Rule } from '@abishek-0412/rulewarden-config';
import type { Violation } from './types.js';

const MAX_EXCERPT = 120;

/** Builds a violation for a rule, using the rule's own message when it has one. */
export function violation(rule: Rule, fallback: string, where: Omit<Violation, 'rule' | 'severity' | 'message'> = {}): Violation {
  return { rule: rule.id, severity: rule.severity, message: rule.message ?? fallback, ...where };
}

/** Trims an excerpt; with `redact`, keeps only the first 4 characters. */
export function excerpt(text: string, redact = false): string {
  const t = text.trim();
  if (redact) return `${t.slice(0, 4)}…`;
  return t.length > MAX_EXCERPT ? `${t.slice(0, MAX_EXCERPT)}…` : t;
}
