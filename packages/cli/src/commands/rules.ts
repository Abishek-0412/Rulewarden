import { CATEGORIES, ConfigError, type RuleView, editConfig, listRules, parseConfig } from '@abishek-0412/rulewarden-config';
import { readConfig, writeConfig } from '@abishek-0412/rulewarden-config/node';
import { type Command, EXIT, type Io } from '../io.js';
import { repoRoot } from '../repo.js';

const MISSING = 'This repo has no rulewarden.yaml yet. Run: rulewarden init';

/** Built-in rules under their category, then the repo's own. */
function print(views: RuleView[], io: Io): void {
  const width = Math.max(...views.map((v) => v.id.length), 0);
  const groups: Array<[string, RuleView[]]> = [
    ...CATEGORIES.map((c): [string, RuleView[]] => [c, views.filter((v) => v.category === c)]),
    ['Your rules', views.filter((v) => !v.builtin)],
  ];
  for (const [name, group] of groups.filter(([, g]) => g.length > 0)) {
    io.out(name);
    for (const v of group) io.out(`  ${v.enabled ? '●' : '○'} ${v.id.padEnd(width)}  ${v.severity.padEnd(7)}  ${v.title}`);
  }
  io.out(`\n${views.filter((v) => v.enabled).length} of ${views.length} rules on`);
}

/** `rules` lists every rule; `rules all-on` switches every rule on first. */
export const rules: Command = async (args, io) => {
  const root = await repoRoot(io.cwd);
  const { text, version } = await readConfig(root);
  if (text === null) throw new ConfigError(MISSING);
  if (args.length > 0 && args[0] !== 'all-on') throw new ConfigError(`Unknown option: ${args[0]}. Use: rulewarden rules [all-on]`);
  const next = args[0] === 'all-on' ? editConfig(text, { kind: 'all-on' }) : text;
  if (next !== text) await writeConfig(root, next, version);
  print(listRules(parseConfig(next)), io);
  return EXIT.ok;
};
