import { type Rule, Rule as RuleSchema } from './schema.js';

export interface BuiltinRule {
  title: string;
  rule: Rule;
}

const define = (title: string, rule: unknown): BuiltinRule => ({ title, rule: RuleSchema.parse(rule) });

/**
 * Built-in rules that hold for any repo. They can be switched off in
 * `disabled`, never edited or removed. Rules that depend on the project
 * (test pairing, file size, logging) are left for each repo to add.
 */
export const RECOMMENDED: readonly BuiltinRule[] = [
  define('No secrets in code', {
    id: 'no-secrets',
    type: 'pattern',
    preset: 'secrets',
    description: 'API keys, access tokens and private keys in added lines.',
    message: 'Remove the secret and load it from the environment or a secrets manager.',
  }),
  define('No .env files', {
    id: 'no-env-files',
    type: 'path',
    forbid: ['**/.env', '**/.env.*'],
    exclude: ['**/.env.example', '**/.env.sample', '**/.env.template'],
    description: 'Environment files usually hold secrets; .env.example and similar are fine.',
    message: 'Do not commit .env files. Commit a .env.example without real values instead.',
  }),
  define('No merge conflict markers', {
    id: 'no-conflict-markers',
    type: 'pattern',
    preset: 'conflict-markers',
    description: 'Leftover <<<<<<<, ======= or >>>>>>> lines from a merge.',
    message: 'Resolve the merge conflict and remove the markers.',
  }),
  define('Agents keep the rules unchanged', {
    id: 'protect-agent-rules',
    type: 'path',
    applies_to: 'agents',
    forbid: [
      '**/AGENTS.md',
      '**/CLAUDE.md',
      'rulewarden.yaml',
      '.cursor/rules/**',
      '.github/copilot-instructions.md',
      '.github/instructions/**',
    ],
    description: 'An AI agent must not edit the instructions or rules it is checked against. People can.',
    message: 'Agents may not change the rule files. Ask a person to make this change.',
  }),
  define('Agents keep CI unchanged', {
    id: 'protect-ci',
    type: 'path',
    applies_to: 'agents',
    forbid: ['.github/workflows/**'],
    description: 'Stops an agent from weakening a CI job to make it pass. People can still edit CI.',
    message: 'Agents may not change CI workflows. Fix the code, or ask a person to change CI.',
  }),
  define('No debugger statements', {
    id: 'no-debugger',
    type: 'pattern',
    regex: ['^\\s*debugger\\s*;?\\s*$'],
    include: ['**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts,vue,svelte}'],
    description: 'A debugger statement pauses the app in every browser with dev tools open.',
    message: 'Remove the debugger statement.',
  }),
];

export const BUILTIN_IDS: ReadonlySet<string> = new Set(RECOMMENDED.map((b) => b.rule.id));
