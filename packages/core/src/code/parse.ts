import { type ParserPlugin, parse } from '@babel/parser';
import type { Node } from '@babel/types';

const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/** True for the JavaScript and TypeScript files the code checks understand. */
export const isCode = (path: string) => CODE.test(path);

/** Babel plugins for a file: TypeScript for .ts (JSX only in .tsx, where <T> is not a cast), JSX for JavaScript. */
function pluginsFor(path: string): ParserPlugin[] {
  if (!/\.[cm]?tsx?$/.test(path)) return ['jsx'];
  const ts: ParserPlugin = ['typescript', { dts: path.endsWith('.d.ts') }];
  return path.endsWith('x') ? [ts, 'jsx'] : [ts];
}

/** Parses JS or TS; returns null for other files or code that does not parse. */
export function parseCode(path: string, text: string): Node | null {
  if (!isCode(path)) return null;
  try {
    return parse(text, { sourceType: 'unambiguous', errorRecovery: true, plugins: pluginsFor(path) }).program;
  } catch {
    return null;
  }
}

const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as { type?: unknown }).type === 'string';

/** Visits every node depth first. Return false from `enter` to skip a node's children. */
export function walk(node: Node, enter: (node: Node) => boolean | undefined): void {
  if (enter(node) === false) return;
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments' || key === 'innerComments') continue;
    for (const child of Array.isArray(value) ? value : [value]) if (isNode(child)) walk(child, enter);
  }
}

/** `console.log`, `fs.promises.readFile`, `eval`; null for computed or complex callees. */
export function calleeName(node: Node): string | null {
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') {
    const object = calleeName(node.object);
    return object === null ? null : `${object}.${node.property.name}`;
  }
  return null;
}

export const lineOf = (node: Node) => node.loc?.start.line ?? 0;
