import type { Commit } from './types.js';

interface AgentSignature {
  name: string;
  trailer?: RegExp;
  author?: RegExp;
  branch?: RegExp;
}

/** How each agent marks its work. First match wins. */
const AGENTS: AgentSignature[] = [
  { name: 'claude', trailer: /^co-authored-by:.*\bclaude\b/im, branch: /^claude\// },
  { name: 'copilot', trailer: /^co-authored-by:.*\bcopilot\b/im, author: /\bcopilot\b/i, branch: /^copilot\// },
  { name: 'cursor', trailer: /^co-authored-by:.*\bcursor\b/im, branch: /^cursor\// },
  { name: 'codex', trailer: /^co-authored-by:.*\bcodex\b/im, author: /\bcodex\b/i, branch: /^codex\// },
  { name: 'aider', author: /\(aider\)$/ },
];

export interface AttributionInput {
  commits: Commit[];
  branch?: string;
  env?: NodeJS.ProcessEnv;
}

const fromEnv = (env: NodeJS.ProcessEnv = {}) => env.RULEWARDEN_AGENT || (env.CLAUDECODE === '1' ? 'claude' : undefined);

const matches = (a: AgentSignature, c: Commit) => a.trailer?.test(c.message) || a.author?.test(c.author);

/**
 * The AI agent behind a change: from the environment the check runs in
 * (an agent running the git hook), then commit trailers and authors, then the branch name.
 */
export function detectAgent({ commits, branch, env }: AttributionInput): string | undefined {
  return (
    fromEnv(env) ??
    AGENTS.find((a) => commits.some((c) => matches(a, c)))?.name ??
    (branch ? AGENTS.find((a) => a.branch?.test(branch))?.name : undefined)
  );
}
