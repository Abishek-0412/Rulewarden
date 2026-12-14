import { parseArgs } from 'node:util';
import { type Scope, check as runCheck, formatJson, formatText } from '@abishek-0412/rulewarden-core';
import { type Command, EXIT } from '../io.js';
import { repoRoot } from '../repo.js';

const OPTIONS = {
  staged: { type: 'boolean' },
  working: { type: 'boolean' },
  base: { type: 'string' },
  head: { type: 'string' },
  format: { type: 'string', default: 'text' },
} as const;

/** Checks staged changes (default) or a range from --base to --head. Fails on any error-severity violation. */
export const check: Command = async (args, io) => {
  const { values } = parseArgs({ args, options: OPTIONS, strict: true });
  if (values.format !== 'text' && values.format !== 'json') throw new Error('--format must be text or json');
  if ([values.staged, values.working, values.base].filter(Boolean).length > 1) throw new Error('Use one of --staged, --working or --base');
  const scope: Scope = values.base
    ? { base: values.base, ...(values.head && { head: values.head }) }
    : values.working
      ? { working: true }
      : { staged: true };
  const report = await runCheck({ repoRoot: await repoRoot(io.cwd), scope, env: io.env });
  io.out(values.format === 'json' ? formatJson(report) : formatText(report));
  return report.violations.some((v) => v.severity === 'error') ? EXIT.broken : EXIT.ok;
};
