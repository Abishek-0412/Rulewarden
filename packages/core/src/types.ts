import type { Rule, Severity } from '@abishek-0412/rulewarden-config';

export type FileStatus = 'added' | 'modified' | 'deleted' | 'renamed';

export interface AddedLine {
  line: number;
  text: string;
}

export interface FileChange {
  path: string;
  status: FileStatus;
  /** The old path of a renamed file. */
  from?: string;
  added: AddedLine[];
}

export interface Commit {
  sha: string;
  author: string;
  email: string;
  message: string;
}

/** Everything a check may look at: what changed, and how to read files before and after. */
export interface ChangeSet {
  files: FileChange[];
  commits: Commit[];
  /** The AI agent that made the change, if one was detected. */
  agent?: string;
  read(path: string): Promise<string | null>;
  readBefore(path: string): Promise<string | null>;
}

export interface Violation {
  rule: string;
  severity: Severity;
  message: string;
  file?: string;
  line?: number;
  /** A short, safe excerpt of what matched. */
  excerpt?: string;
  commit?: string;
}

export interface CheckContext {
  changes: ChangeSet;
  /** The changed files the rule applies to (after include and exclude). */
  files: FileChange[];
}

/** Finds what one rule type forbids. Each rule type has one checker. */
export type Checker<T extends Rule['type'] = Rule['type']> = (
  rule: Extract<Rule, { type: T }>,
  ctx: CheckContext,
) => Violation[] | Promise<Violation[]>;
