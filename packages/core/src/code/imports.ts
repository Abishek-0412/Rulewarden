import type { Node } from '@babel/types';
import { lineOf, walk } from './parse.js';

export interface ImportRef {
  source: string;
  line: number;
}

const literal = (node: Node | undefined | null) => (node?.type === 'StringLiteral' ? node.value : null);

/** The module a node loads: import/export from, require('x'), import('x'). */
function sourceOf(node: Node): string | null {
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'ExportNamedDeclaration':
      return literal(node.source);
    case 'CallExpression': {
      const isRequire = node.callee.type === 'Identifier' && node.callee.name === 'require';
      return isRequire || node.callee.type === 'Import' ? literal(node.arguments[0] as Node | undefined) : null;
    }
    case 'ImportExpression':
      return literal(node.source);
    default:
      return null;
  }
}

/** Every module a file loads, with its line. */
export function importsOf(ast: Node): ImportRef[] {
  const found: ImportRef[] = [];
  walk(ast, (node) => {
    const source = sourceOf(node);
    if (source !== null) found.push({ source, line: lineOf(node) });
    return undefined;
  });
  return found;
}

/** True when `source` is the package itself or a path inside it (lodash, lodash/fp). */
export const isPackage = (source: string, name: string) => source === name || source.startsWith(`${name}/`);
