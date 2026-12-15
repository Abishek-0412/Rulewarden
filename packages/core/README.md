# @abishek-0412/rulewarden-core

**The checks engine behind [Rulewarden](https://www.npmjs.com/package/rulewarden).** It reads changes from git (staged changes, the working tree or a commit range) and runs the rules in `rulewarden.yaml` against them.

Most people want the [`rulewarden`](https://www.npmjs.com/package/rulewarden) command line tool or the [MCP server](https://www.npmjs.com/package/@abishek-0412/rulewarden-mcp). Use this package to build your own integration: a bot, an editor extension, or a custom CI report.

```sh
npm install @abishek-0412/rulewarden-core
```

Requires Node.js 22 or later and git.

## Check a repo

```ts
import { check, formatText } from '@abishek-0412/rulewarden-core';

const report = await check({ repoRoot: process.cwd(), scope: { staged: true } });
console.log(formatText(report));

const failed = report.violations.some((v) => v.severity === 'error');
process.exitCode = failed ? 1 : 0;
```

`check` reads `rulewarden.yaml` from `repoRoot`, collects the changes in `scope`, and runs every active rule.

| Scope                               | Checks                                      |
| ----------------------------------- | ------------------------------------------- |
| `{ staged: true }`                  | Staged changes, as the pre-commit hook does |
| `{ working: true }`                 | All uncommitted changes, new files included |
| `{ base: 'main' }`                  | The commits since `main`, as in CI          |
| `{ base: 'main', head: 'feature' }` | The commits from `main` to `feature`        |

Pass `env` (such as `process.env`) to detect when the check runs inside an AI agent, for rules with `applies_to: agents`.

## The report

```ts
interface Report {
  violations: Violation[];
  checked: string[]; // ids of the rules that ran
  skipped: { rule: string; reason: string }[]; // rules that did not run, and why
  agent?: string; // the AI agent that made the changes, if one was detected
}

interface Violation {
  rule: string;
  severity: 'error' | 'warning';
  message: string;
  file?: string;
  line?: number;
  excerpt?: string; // a short, safe excerpt of what matched; secrets are redacted
  commit?: string;
}
```

`formatText(report)` prints the report as people see it in the hook; `formatJson(report)` returns it as JSON.

## Lower-level pieces

| Export           | What it does                                         |
| ---------------- | ---------------------------------------------------- |
| `collectChanges` | Reads a change set from git for a scope              |
| `runChecks`      | Runs a parsed config against a change set you supply |
| `detectAgent`    | Works out whether changes came from an AI agent      |
| `CHECKERS`       | The checker for each rule type                       |
| `matcher`        | The glob matcher used by `include` and `exclude`     |

The `rulewarden.yaml` format itself lives in [`@abishek-0412/rulewarden-config`](https://www.npmjs.com/package/@abishek-0412/rulewarden-config).

## How checks behave

- They look only at what changed, so old violations never fail a check.
- They are deterministic: no AI model runs and nothing is sent over the network.
- Git runs with argument lists, never a shell; refs that look like options are refused.

Source and issues: [github.com/Abishek-0412/Rulewarden](https://github.com/Abishek-0412/Rulewarden). License: MIT.
