import { functionsOf } from '../code/complexity.js';
import { parsedFiles } from '../code/source.js';
import type { Checker, CheckContext, Violation } from '../types.js';
import { violation } from '../violation.js';

type MetricRule = Parameters<Checker<'metric'>>[0];

const countLines = (text: string) => (text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0));

/** Touched files over the line limit. */
async function lines(rule: MetricRule, { files, changes }: CheckContext): Promise<Violation[]> {
  const counted = await Promise.all(
    files.filter((f) => f.status !== 'deleted').map(async (f) => ({ f, lines: countLines((await changes.read(f.path)) ?? '') })),
  );
  return counted
    .filter(({ lines }) => lines > rule.max)
    .map(({ f, lines }) => violation(rule, `${f.path} has ${lines} lines (max ${rule.max})`, { file: f.path }));
}

/** Functions over the complexity limit that this change touched. */
async function complexity(rule: MetricRule, { files, changes }: CheckContext): Promise<Violation[]> {
  return (await parsedFiles(files, changes)).flatMap(({ file, ast, added }) =>
    functionsOf(ast)
      .filter((fn) => fn.complexity > rule.max && [...added].some((l) => l >= fn.start && l <= fn.end))
      .map((fn) =>
        violation(rule, `${fn.name} has complexity ${fn.complexity} (max ${rule.max})`, {
          file: file.path,
          line: fn.start,
          excerpt: fn.name,
        }),
      ),
  );
}

export const checkMetric: Checker<'metric'> = (rule, ctx) => (rule.metric === 'lines' ? lines(rule, ctx) : complexity(rule, ctx));
