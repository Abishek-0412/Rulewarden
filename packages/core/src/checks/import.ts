import { importsOf, isPackage } from '../code/imports.js';
import { parsedFiles } from '../code/source.js';
import type { Checker, Violation } from '../types.js';
import { violation } from '../violation.js';

/** New imports of forbidden packages, and changed files that do not import a required one. */
export const checkImport: Checker<'import'> = async (rule, { files, changes }) => {
  const forbid = rule.forbid ?? [];
  const require = rule.require ?? [];
  return (await parsedFiles(files, changes)).flatMap(({ file, ast, added }): Violation[] => {
    const imports = importsOf(ast);
    const forbidden = imports
      .filter((i) => added.has(i.line))
      .flatMap((i) => forbid.filter((name) => isPackage(i.source, name)).map((name) => ({ i, name })))
      .map(({ i, name }) => violation(rule, `Do not import ${name}`, { file: file.path, line: i.line, excerpt: i.source }));
    const missing = require
      .filter((name) => !imports.some((i) => isPackage(i.source, name)))
      .map((name) => violation(rule, `${file.path} must import ${name}`, { file: file.path }));
    return [...forbidden, ...missing];
  });
};
