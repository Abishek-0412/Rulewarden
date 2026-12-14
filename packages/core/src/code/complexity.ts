import type { Node } from '@babel/types';
import { lineOf, walk } from './parse.js';

export interface FunctionComplexity {
  name: string;
  start: number;
  end: number;
  complexity: number;
}

const FUNCTION = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ObjectMethod',
  'ClassMethod',
  'ClassPrivateMethod',
]);
const BRANCH = new Set([
  'IfStatement',
  'ConditionalExpression',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'CatchClause',
]);

/** 1 for a branch point: if, ?:, loops, catch, a switch case with a test, &&, ||, ??. */
function branches(node: Node): number {
  if (BRANCH.has(node.type)) return 1;
  if (node.type === 'SwitchCase') return node.test ? 1 : 0;
  if (node.type === 'LogicalExpression') return 1;
  return 0;
}

function nameOf(fn: Node): string {
  if ((fn.type === 'FunctionDeclaration' || fn.type === 'FunctionExpression') && fn.id) return fn.id.name;
  if ((fn.type === 'ObjectMethod' || fn.type === 'ClassMethod') && fn.key.type === 'Identifier') return fn.key.name;
  return '(anonymous)';
}

/** Cyclomatic complexity of one function; nested functions count on their own. */
function measure(fn: Node): number {
  let total = 1;
  walk(fn, (node) => {
    if (node !== fn && FUNCTION.has(node.type)) return false;
    total += branches(node);
    return undefined;
  });
  return total;
}

/** Every function in a file with its line range and complexity. */
export function functionsOf(ast: Node): FunctionComplexity[] {
  const found: FunctionComplexity[] = [];
  walk(ast, (node) => {
    if (FUNCTION.has(node.type))
      found.push({ name: nameOf(node), start: lineOf(node), end: node.loc?.end.line ?? 0, complexity: measure(node) });
    return undefined;
  });
  return found;
}
