import type { Checker } from '../types.js';
import { violation } from '../violation.js';

const countLines = (text: string) => (text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0));

/** Touched files over the line limit. (Complexity needs a code parser; see the ast checks.) */
export const checkMetric: Checker<'metric'> = async (rule, { files, changes }) => {
  if (rule.metric !== 'lines') return [];
  const results = await Promise.all(
    files.filter((f) => f.status !== 'deleted').map(async (f) => ({ f, lines: countLines((await changes.read(f.path)) ?? '') })),
  );
  return results
    .filter(({ lines }) => lines > rule.max)
    .map(({ f, lines }) => violation(rule, `${f.path} has ${lines} lines (max ${rule.max})`, { file: f.path }));
};
