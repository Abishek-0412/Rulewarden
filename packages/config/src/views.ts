import { type BuiltinRule, type Category, RECOMMENDED } from './recommended.js';
import type { ConfigFile, Rule, RuleType, Severity } from './schema.js';

/** One rule as a settings screen shows it. */
export interface RuleView {
  id: string;
  type: RuleType;
  severity: Severity;
  /** Built-in rules can only be switched on or off. */
  builtin: boolean;
  enabled: boolean;
  title: string;
  /** Built-in rules only. */
  category?: Category;
  description?: string;
  rule: Rule;
}

const view = (rule: Rule, title: string, builtin: boolean, enabled: boolean, category?: Category): RuleView => ({
  id: rule.id,
  type: rule.type,
  severity: rule.severity,
  builtin,
  enabled,
  title,
  ...(category && { category }),
  ...(rule.description && { description: rule.description }),
  rule,
});

/** Off in `disabled` always wins; off-by-default rules need to be in `enabled`. */
export const builtinOn = (config: ConfigFile, b: BuiltinRule): boolean =>
  !config.disabled.includes(b.rule.id) && (b.on || config.enabled.includes(b.rule.id));

/** Every rule the file knows about: built-in ones first, then the repo's own. */
export function listRules(config: ConfigFile): RuleView[] {
  const builtins =
    config.defaults === 'recommended' ? RECOMMENDED.map((b) => view(b.rule, b.title, true, builtinOn(config, b), b.category)) : [];
  return [...builtins, ...config.rules.map((rule) => view(rule, rule.message ?? rule.id, false, rule.enabled))];
}

/** The rules a check should run. */
export const activeRules = (config: ConfigFile): Rule[] =>
  listRules(config)
    .filter((r) => r.enabled)
    .map((r) => r.rule);
