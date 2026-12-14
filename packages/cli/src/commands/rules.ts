import { ConfigError, listRules, parseConfig } from '@abishek-0412/rulewarden-config';
import { readConfig } from '@abishek-0412/rulewarden-config/node';
import { type Command, EXIT } from '../io.js';
import { repoRoot } from '../repo.js';

/** Lists every rule with whether it is on, built in or the repo's own. */
export const rules: Command = async (_args, io) => {
  const { text } = await readConfig(await repoRoot(io.cwd));
  if (text === null) throw new ConfigError('This repo has no rulewarden.yaml yet. Run: rulewarden init');
  const views = listRules(parseConfig(text));
  const width = Math.max(...views.map((v) => v.id.length), 0);
  for (const v of views)
    io.out(`${v.enabled ? '●' : '○'} ${v.id.padEnd(width)}  ${(v.builtin ? 'built-in' : v.type).padEnd(10)}  ${v.title}`);
  io.out(`\n${views.filter((v) => v.enabled).length} of ${views.length} rules on`);
  return EXIT.ok;
};
