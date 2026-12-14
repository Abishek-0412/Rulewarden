import type { Node } from '@babel/types';
import { calleeName, lineOf, walk } from '../code/parse.js';
import { parsedFiles } from '../code/source.js';
import type { Checker, Violation } from '../types.js';
import { violation } from '../violation.js';

function callsOn(ast: Node, lines: Set<number>, names: Set<string>): Array<{ name: string; line: number }> {
  const found: Array<{ name: string; line: number }> = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression' && node.type !== 'NewExpression') return undefined;
    const name = calleeName(node.callee);
    if (name !== null && names.has(name) && lines.has(lineOf(node))) found.push({ name, line: lineOf(node) });
    return undefined;
  });
  return found;
}

/** Forbidden calls such as console.log or eval, on added lines. */
export const checkCall: Checker<'call'> = async (rule, { files, changes }) => {
  const names = new Set(rule.forbid);
  return (await parsedFiles(files, changes)).flatMap(({ file, ast, added }): Violation[] =>
    callsOn(ast, added, names).map(({ name, line }) => violation(rule, `Do not call ${name}`, { file: file.path, line, excerpt: name })),
  );
};
