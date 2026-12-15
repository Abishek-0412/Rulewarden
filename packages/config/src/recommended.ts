import { type Rule, Rule as RuleSchema } from './schema.js';

/** The groups built-in rules are shown in, in this order. */
export const CATEGORIES = ['Security', 'Agent guardrails', 'Tests', 'Code quality', 'Size limits', 'Git and docs'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface BuiltinRule {
  title: string;
  category: Category;
  /** Off-by-default rules depend on the project; a repo switches them on in `enabled`. */
  on: boolean;
  rule: Rule;
}

const define = (category: Category, title: string, rule: unknown, on = true): BuiltinRule => ({
  title,
  category,
  on,
  rule: RuleSchema.parse(rule),
});

const JS = '**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts,vue,svelte}';
const CODE = '**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts,vue,svelte,py,go,rb,java,kt,cs,php,rs,swift}';
const TESTS = [
  '**/*.{test,spec}.*',
  '**/__tests__/**',
  '**/test/**',
  '**/tests/**',
  '**/e2e/**',
  '**/test_*.py',
  '**/*_test.py',
  '**/*_test.go',
];

const security = [
  define('Security', 'No secrets in code', {
    id: 'no-secrets',
    type: 'pattern',
    preset: 'secrets',
    description: 'API keys, access tokens and private keys in added lines.',
    message: 'Remove the secret and load it from the environment or a secrets manager.',
  }),
  define('Security', 'No .env files', {
    id: 'no-env-files',
    type: 'path',
    forbid: ['**/.env', '**/.env.*'],
    exclude: ['**/.env.example', '**/.env.sample', '**/.env.template'],
    description: 'Environment files usually hold secrets; .env.example and similar are fine.',
    message: 'Do not commit .env files. Commit a .env.example without real values instead.',
  }),
  define('Security', 'No unsanitised HTML', {
    id: 'no-unsafe-html',
    type: 'pattern',
    severity: 'warning',
    regex: ['dangerouslySetInnerHTML', '\\.(?:inner|outer)HTML\\s*\\+?=(?!=)', '\\bv-html\\s*='],
    include: [JS, '**/*.html'],
    description: 'HTML from users or other systems can run scripts in the page (XSS).',
    message: 'Render it as text, or sanitise it first, for example with DOMPurify.',
  }),
];

const agents = [
  define('Agent guardrails', 'Agents keep the rules unchanged', {
    id: 'protect-agent-rules',
    type: 'path',
    applies_to: 'agents',
    forbid: [
      '**/AGENTS.md',
      '**/CLAUDE.md',
      '**/GEMINI.md',
      'rulewarden.yaml',
      '.cursor/rules/**',
      '.cursorrules',
      '.windsurfrules',
      '.windsurf/rules/**',
      '.clinerules',
      '.clinerules/**',
      '.claude/settings.json',
      '.claude/settings.local.json',
      '.github/copilot-instructions.md',
      '.github/instructions/**',
    ],
    description: 'An AI agent must not edit the instructions, rules or permissions it is checked against. People can.',
    message: 'Agents may not change the rule files. Ask a person to make this change.',
  }),
  define('Agent guardrails', 'Agents keep CI unchanged', {
    id: 'protect-ci',
    type: 'path',
    applies_to: 'agents',
    forbid: [
      '.github/workflows/**',
      '.gitlab-ci.yml',
      '.circleci/**',
      '.buildkite/**',
      'azure-pipelines.yml',
      'bitbucket-pipelines.yml',
      'Jenkinsfile',
    ],
    description: 'Stops an agent from weakening a CI job to make it pass. People can still edit CI.',
    message: 'Agents may not change CI workflows. Fix the code, or ask a person to change CI.',
  }),
  define('Agent guardrails', 'Agents add migrations, never edit them', {
    id: 'agents-keep-migrations',
    type: 'path',
    applies_to: 'agents',
    forbid: ['**/migrations/**', '**/migrate/**', '**/db/migration/**'],
    exclude: ['**/meta/_journal.json', '**/migration_lock.toml'],
    allow_change: ['added'],
    description: 'A migration that has run somewhere must stay as it is; changing it splits databases apart.',
    message: 'Leave existing migrations as they are. Add a new migration with the change.',
  }),
];

const tests = [
  define('Tests', 'No focused tests', {
    id: 'no-focused-tests',
    type: 'pattern',
    regex: ['\\b(?:describe|it|test|context|suite)\\.only\\s*\\(', '(?<![.\\w])(?:fit|fdescribe|ftest)\\s*\\('],
    include: TESTS,
    description: '.only, fit and fdescribe make the runner skip every other test, so CI passes without running them.',
    message: 'Remove .only (or the f prefix) so the whole suite runs.',
  }),
  define('Tests', 'Agents do not skip tests', {
    id: 'agents-no-skipped-tests',
    type: 'pattern',
    applies_to: 'agents',
    regex: [
      '\\b(?:describe|it|test|context|suite)\\.skip\\s*\\(',
      '(?<![.\\w])(?:xit|xdescribe|xtest)\\s*\\(',
      '@pytest\\.mark\\.skip',
      '@unittest\\.skip',
      '\\bt\\.Skip(?:Now|f)?\\s*\\(',
    ],
    include: TESTS,
    description: 'Skipping a failing test hides the problem instead of fixing it.',
    message: 'Fix the code or the test instead of skipping it. If it must be skipped, ask a person.',
  }),
  define('Tests', 'Agents do not delete tests', {
    id: 'agents-keep-test-files',
    type: 'path',
    applies_to: 'agents',
    forbid: TESTS,
    allow_change: ['added', 'modified', 'renamed'],
    description: 'Deleting a failing test is the easiest way to make a suite pass.',
    message: 'Keep the test file. Fix the code or the test, or ask a person to remove it.',
  }),
  define(
    'Tests',
    'Changed source has a changed test',
    {
      id: 'tests-beside-source',
      type: 'pair',
      when: 'src/**/*.{js,jsx,ts,tsx}',
      require: '{dir}/{name}.test.{ext}',
      exclude: ['**/*.{test,spec}.*', '**/*.d.ts', '**/index.*', '**/types.ts'],
      description: 'Each source file in src/ has a test next to it, e.g. src/cart.ts and src/cart.test.ts.',
      message: 'Update or add the test next to this file.',
    },
    false,
  ),
];

const quality = [
  define('Code quality', 'No debugger statements', {
    id: 'no-debugger',
    type: 'pattern',
    regex: ['^\\s*debugger\\s*;?\\s*$'],
    include: [JS],
    description: 'A debugger statement pauses the app in every browser with dev tools open.',
    message: 'Remove the debugger statement.',
  }),
  define('Code quality', 'No console.log', {
    id: 'no-console-log',
    type: 'call',
    severity: 'warning',
    forbid: ['console.log', 'console.debug'],
    exclude: [...TESTS, '**/scripts/**', '**/bin/**', '**/cli.*'],
    description: 'Leftover debug output. Scripts and command-line tools are left out, since printing is their job.',
    message: 'Remove it, or use the project’s logger.',
  }),
  define('Code quality', 'No @ts-ignore', {
    id: 'no-ts-ignore',
    type: 'pattern',
    severity: 'warning',
    regex: ['@ts-(?:ignore|nocheck)\\b'],
    include: [JS],
    description: '@ts-ignore hides every type error on the line, including ones added later.',
    message: 'Fix the type, or use @ts-expect-error with a reason.',
  }),
  define('Code quality', 'TODOs name a ticket', {
    id: 'todo-needs-ticket',
    type: 'pattern',
    severity: 'warning',
    regex: ['\\b(?:TODO|FIXME)\\b(?!.*(?:\\b[A-Z][A-Z0-9]+-\\d+|#\\d+))'],
    include: [CODE],
    description: 'A TODO without a ticket is usually never done.',
    message: 'Add the ticket, e.g. TODO(ABC-123), or do it now.',
  }),
];

const size = [
  define(
    'Size limits',
    'Files stay under 300 lines',
    {
      id: 'max-file-lines',
      type: 'metric',
      metric: 'lines',
      max: 300,
      include: [CODE],
      description: 'Long files usually do several jobs; split them by job.',
      message: 'Split this file into smaller ones, each with one job.',
    },
    false,
  ),
  define(
    'Size limits',
    'Components stay under 200 lines',
    {
      id: 'max-component-lines',
      type: 'metric',
      metric: 'lines',
      max: 200,
      include: ['**/*.{jsx,tsx,vue,svelte}'],
      description: 'A UI component over 200 lines, markup included, usually holds several components.',
      message: 'Split it into smaller components.',
    },
    false,
  ),
  define(
    'Size limits',
    'Functions stay simple',
    {
      id: 'max-function-complexity',
      type: 'metric',
      metric: 'complexity',
      max: 10,
      include: [JS],
      description: 'Functions with more than 10 branches are hard to read and test.',
      message: 'Extract well-named helpers or return early to cut the branches.',
    },
    false,
  ),
];

const git = [
  define('Git and docs', 'No merge conflict markers', {
    id: 'no-conflict-markers',
    type: 'pattern',
    preset: 'conflict-markers',
    description: 'Leftover <<<<<<< or >>>>>>> lines from a merge.',
    message: 'Resolve the merge conflict and remove the markers.',
  }),
  define(
    'Git and docs',
    'Commit messages name a ticket',
    {
      id: 'commit-names-ticket',
      type: 'commit',
      pattern: '\\b[A-Z][A-Z0-9]+-\\d+\\b|#\\d+',
      description: 'Each commit links to its ticket, e.g. ABC-123 or #42.',
      message: 'Put the ticket id in the first line of the commit message.',
    },
    false,
  ),
  define(
    'Git and docs',
    'Source changes update the changelog',
    {
      id: 'changelog-with-source',
      type: 'pair',
      when: 'src/**',
      require: 'CHANGELOG.md',
      description: 'Changes under src/ come with a CHANGELOG.md entry.',
      message: 'Add a line to CHANGELOG.md describing the change.',
    },
    false,
  ),
];

/**
 * Built-in rules. They can be switched on or off, never edited or removed.
 * Rules marked off depend on the project, so each repo switches them on itself.
 */
export const RECOMMENDED: readonly BuiltinRule[] = [...security, ...agents, ...tests, ...quality, ...size, ...git];

export const BUILTIN_IDS: ReadonlySet<string> = new Set(RECOMMENDED.map((b) => b.rule.id));
