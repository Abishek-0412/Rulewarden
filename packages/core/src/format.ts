import type { Report } from './run.js';
import type { Violation } from './types.js';

const ICON = { error: '✖', warning: '⚠' } as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function place(v: Violation): string {
  if (v.file) return v.line ? `${v.file}:${v.line}` : v.file;
  return v.commit ? `commit ${v.commit.slice(0, 7)}` : '';
}

const line = (v: Violation) =>
  [`${ICON[v.severity]} ${place(v)}`, v.rule, v.message, v.excerpt && `(${v.excerpt})`].filter(Boolean).join('  ');

/** A short text report that people and agents can both act on. */
export function formatText(report: Report): string {
  const checked = `${plural(report.checked.length, 'rule')} checked${report.agent ? ` · changes by ${report.agent}` : ''}`;
  const notices = (report.notices ?? []).map((n) => `⚠ ${n}`);
  if (report.violations.length === 0) return [...notices, `✔ Rulewarden: all rules pass (${checked})`].join('\n');
  const errors = report.violations.filter((v) => v.severity === 'error').length;
  const footer = `Rulewarden: ${plural(errors, 'error')}, ${plural(report.violations.length - errors, 'warning')} · ${checked}`;
  const fix = errors ? ['Fix the errors above, then commit again.'] : [];
  return [...notices, ...report.violations.map(line), '', footer, ...fix].join('\n');
}

export const formatJson = (report: Report) => JSON.stringify(report, null, 2);
