import type { Node } from '@babel/types';
import type { ChangeSet, FileChange } from '../types.js';
import { isCode, parseCode } from './parse.js';

export interface ParsedFile {
  file: FileChange;
  ast: Node;
  /** Line numbers added by this change. */
  added: Set<number>;
}

/** Parses the new version of each changed code file; deleted, unreadable and unparsable files are left out. */
export async function parsedFiles(files: FileChange[], changes: ChangeSet): Promise<ParsedFile[]> {
  const parsed = await Promise.all(
    files
      .filter((f) => f.status !== 'deleted' && isCode(f.path))
      .map(async (file) => {
        const text = await changes.read(file.path);
        const ast = text === null ? null : parseCode(file.path, text);
        return ast && { file, ast, added: new Set(file.added.map((a) => a.line)) };
      }),
  );
  return parsed.filter((p): p is ParsedFile => p !== null);
}
