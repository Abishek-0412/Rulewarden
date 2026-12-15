import { type ConfigFile, type Rule, activeRules } from '@abishek-0412/rulewarden-config';
import { CHECKERS } from './checks/index.js';
import { matcher } from './glob.js';
import type { ChangeSet, Checker, Violation } from './types.js';

export interface Report {
  violations: Violation[];
  /** Ids of the rules that ran. */
  checked: string[];
  /** Rules that did not run, and why. */
  skipped: Array<{ rule: string; reason: string }>;
  agent?: string;
  /** Parts of rulewarden.yaml that were ignored, such as a setting from a newer version. */
  notices?: string[];
}

const skipReason = (rule: Rule, changes: ChangeSet) =>
  rule.applies_to === 'agents' && !changes.agent ? 'applies to AI agents only' : undefined;

async function runRule(rule: Rule, changes: ChangeSet): Promise<Violation[]> {
  const include = matcher(rule.include, true);
  const exclude = matcher(rule.exclude, false);
  const files = changes.files.filter((f) => include(f.path) && !exclude(f.path));
  const checker = CHECKERS[rule.type] as Checker;
  return checker(rule, { changes, files });
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** File then line, by character code, so the order is the same on every machine. */
const byPlace = (a: Violation, b: Violation) => compare(a.file ?? '', b.file ?? '') || (a.line ?? 0) - (b.line ?? 0);

/** Runs every active rule against a change set. */
export async function runChecks(config: ConfigFile, changes: ChangeSet): Promise<Report> {
  const report: Report = {
    violations: [],
    checked: [],
    skipped: [],
    ...(changes.agent && { agent: changes.agent }),
    ...(config.notices && { notices: config.notices }),
  };
  for (const rule of activeRules(config)) {
    const reason = skipReason(rule, changes);
    if (reason) {
      report.skipped.push({ rule: rule.id, reason });
      continue;
    }
    report.violations.push(...(await runRule(rule, changes)));
    report.checked.push(rule.id);
  }
  report.violations.sort(byPlace);
  return report;
}
