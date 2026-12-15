import { type ConfigFile, type RuleView, listRules, parseConfig } from '@abishek-0412/rulewarden-config';
import { readConfig } from '@abishek-0412/rulewarden-config/node';
import { matcher } from '@abishek-0412/rulewarden-core';
import { clean } from './safe.js';

/** The repo's rules, read fresh each call so edits apply at once. */
export async function loadRules(repoRoot: string): Promise<ConfigFile> {
  const { text } = await readConfig(repoRoot);
  if (text === null)
    throw new Error('This repo has no rulewarden.yaml, so there are no rules to follow. A person can add one with: rulewarden init');
  return parseConfig(text);
}

/** Whether a rule says anything about one file: its forbidden paths, or its include and exclude. */
function appliesTo(view: RuleView, path: string): boolean {
  const { rule } = view;
  if (rule.type === 'commit') return false;
  if (!matcher(rule.include, true)(path) || matcher(rule.exclude, false)(path)) return false;
  if (rule.type === 'path') return matcher(rule.forbid, false)(path);
  if (rule.type === 'pair') return matcher([rule.when], false)(path);
  if (rule.type === 'dependency') return path === 'package.json' || path.endsWith('/package.json');
  return true;
}

export const rulesFor = (config: ConfigFile, path: string) => listRules(config).filter((v) => v.enabled && appliesTo(v, path));

/** One line per rule: id, kind, severity, and what to do. */
export function describe(view: RuleView): string {
  const kind = view.builtin ? `built-in, ${view.category}` : view.type;
  const who = view.rule.applies_to === 'agents' ? ', agents only' : '';
  const status = view.enabled ? '' : ' [off]';
  return `- ${view.id} (${kind}, ${view.severity}${who})${status}: ${clean(view.rule.message ?? view.title, 300)}`;
}

/** Everything about one rule, for fixing a violation correctly. */
export function explain(view: RuleView): string {
  const { id, enabled, severity, message, description, applies_to, type, ...settings } = view.rule;
  return [
    `Rule ${id}${view.builtin ? ' (built-in)' : ''}: ${clean(view.title, 300)}`,
    `Type: ${type}. Severity: ${severity}. ${enabled && view.enabled ? 'On' : 'Off'}. Applies to: ${applies_to === 'agents' ? 'AI agents only' : 'everyone'}.`,
    description && `Why: ${clean(description, 500)}`,
    message && `How to fix: ${clean(message, 500)}`,
    `Settings: ${clean(JSON.stringify(settings), 1500)}`,
  ]
    .filter(Boolean)
    .join('\n');
}
