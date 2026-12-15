# rulewarden

**Turns the rules you give AI coding agents into checks that run on every commit.**

A rule written in `AGENTS.md` or `CLAUDE.md` is a request: agents follow it most of the time, then quietly break it. Rulewarden writes the rules that matter into `rulewarden.yaml` and checks them in a git hook, in CI and inside the agent's own loop. A broken rule stops the commit with a message the agent can read and fix.

```text
$ git commit -m "Add checkout flow"
✖ .env  no-env-files  Do not commit .env files. Commit a .env.example without real values instead.
✖ src/app.ts:2  no-debugger  Remove the debugger statement.  (debugger;)

Rulewarden: 2 errors, 0 warnings · 14 rules checked · changes by agent
Fix the errors above, then commit again.
```

- **Deterministic.** No AI runs at check time, and nothing is sent over the network.
- **Checks only what changed.** A repo with old violations can adopt it today.
- **Works for people and agents.** Some rules can apply to AI agents only, such as "agents must not edit CI".
- **Works with any agent.** Claude Code, Codex, Cursor, Copilot, Aider, or anything that commits through git.

## Contents

- [What you can use it for](#what-you-can-use-it-for)
- [Quick start](#quick-start)
- [Commands](#commands)
- [Built-in rules](#built-in-rules)
- [Writing your own rules](#writing-your-own-rules)
- [Rule types, with examples](#rule-types-with-examples)
- [Rules for agents only](#rules-for-agents-only)
- [In CI](#in-ci)
- [Inside the agent: MCP server](#inside-the-agent-mcp-server)
- [Existing hooks and husky](#existing-hooks-and-husky)
- [FAQ](#faq)

## What you can use it for

| You want to…                                                          | Rule                                                                                                       |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Stop API keys, tokens and private keys reaching git                   | `no-secrets` (built in)                                                                                    |
| Stop `.env` files being committed                                     | `no-env-files` (built in)                                                                                  |
| Catch leftover merge conflict markers and `debugger`                  | `no-conflict-markers`, `no-debugger` (built in)                                                            |
| Keep agents from editing CI workflows or their own rule files         | `protect-ci`, `protect-agent-rules` (built in)                                                             |
| Let agents add database migrations but never edit old ones            | `agents-keep-migrations` (built in)                                                                        |
| Stop `.only` tests, and agents skipping or deleting tests             | `no-focused-tests`, `agents-no-skipped-tests`, `agents-keep-test-files` (built in)                         |
| Flag `console.log`, `@ts-ignore`, raw HTML and TODOs without a ticket | `no-console-log`, `no-ts-ignore`, `no-unsafe-html`, `todo-needs-ticket` (built in, warnings)               |
| Keep files and functions small                                        | `max-file-lines`, `max-component-lines`, `max-function-complexity` (built in, off), or [`metric`](#metric) |
| Make every source change come with its test                           | `tests-beside-source` (built in, off), or [`pair`](#pair)                                                  |
| Put a ticket id in every commit message                               | `commit-names-ticket` (built in, off), or [`commit`](#commit) for another format                           |
| Ban a library, such as `axios` or `moment`                            | [`import`](#import) with `forbid`                                                                          |
| Keep layers apart, such as no database code in UI components          | [`import`](#import) with `include`                                                                         |
| Ban `eval` or other calls                                             | [`call`](#call)                                                                                            |
| Keep file names in one style, such as kebab-case                      | [`filename`](#filename)                                                                                    |
| Control which npm packages can be added                               | [`dependency`](#dependency)                                                                                |
| Ban any text pattern, such as internal hostnames                      | [`pattern`](#pattern)                                                                                      |

## Quick start

Requires Node.js 22 or later and git.

```sh
npm install --save-dev rulewarden
npx rulewarden init           # creates rulewarden.yaml with the built-in rules on
npx rulewarden hook install   # checks every commit from now on
```

Commit `rulewarden.yaml`. From now on, a commit that breaks a rule with severity `error` is stopped.

Try it before you commit:

```sh
npx rulewarden check --working   # all uncommitted changes, new files included
npx rulewarden rules             # which rules are on
```

## Commands

| Command                          | What it does                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------- |
| `rulewarden init`                | Creates `rulewarden.yaml` with the built-in rules on. Leaves an existing file alone.            |
| `rulewarden check`               | Checks staged changes (the same as `--staged`). This is what the hook runs.                     |
| `rulewarden check --working`     | Checks all uncommitted changes, new files included.                                             |
| `rulewarden check --base main`   | Checks the commits since `main`, for CI. Add `--head <ref>` to end somewhere other than `HEAD`. |
| `rulewarden check --format json` | Prints the report as JSON, for scripts and CI annotations.                                      |
| `rulewarden rules`               | Lists every rule by category, with whether it is on and its severity.                           |
| `rulewarden rules all-on`        | Switches every rule on: all built-in rules, including those off by default, and your own.       |
| `rulewarden hook install`        | Adds the pre-commit hook. Follows `core.hooksPath` and never overwrites another tool's hook.    |
| `rulewarden hook uninstall`      | Removes the hook it installed.                                                                  |

Exit codes: `0` all good (warnings are allowed), `1` a rule with severity `error` was broken, `2` the check could not run, for example because `rulewarden.yaml` is invalid.

## Built-in rules

Twenty rules come built in, in six categories. They can be switched on or off, but not edited or removed. **Agents only** rules check only an AI agent's commits (see [Rules for agents only](#rules-for-agents-only)). Warnings are reported but never stop a commit.

**Security**

| Rule             | Stops                                                                                | Default        |
| ---------------- | ------------------------------------------------------------------------------------ | -------------- |
| `no-secrets`     | API keys, tokens and private keys in added lines (reported redacted)                 | On             |
| `no-env-files`   | Committing `.env` files (`.env.example`, `.env.sample` and `.env.template` are fine) | On             |
| `no-unsafe-html` | `dangerouslySetInnerHTML`, `innerHTML =`, `outerHTML =` and `v-html`                 | On, as warning |

**Agent guardrails**

| Rule                     | Stops                                                                                                                                        | Default         |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `protect-agent-rules`    | Editing `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `rulewarden.yaml`, Cursor, Windsurf, Cline and Copilot rule files, or `.claude/settings.json` | On, agents only |
| `protect-ci`             | Editing CI: GitHub Actions, GitLab, CircleCI, Buildkite, Azure Pipelines, Bitbucket and `Jenkinsfile`                                        | On, agents only |
| `agents-keep-migrations` | Editing or deleting existing files in `migrations/`, `migrate/` or `db/migration/`; new ones are fine                                        | On, agents only |

**Tests**

| Rule                      | Stops                                                                   | Default         |
| ------------------------- | ----------------------------------------------------------------------- | --------------- |
| `no-focused-tests`        | `.only`, `fit` and `fdescribe` in test files                            | On              |
| `agents-no-skipped-tests` | `.skip`, `xit`, `@pytest.mark.skip`, `@unittest.skip` and Go's `t.Skip` | On, agents only |
| `agents-keep-test-files`  | Deleting test files                                                     | On, agents only |
| `tests-beside-source`     | Changing `src/cart.ts` without changing `src/cart.test.ts`              | Off             |

**Code quality**

| Rule                | Stops                                                                              | Default        |
| ------------------- | ---------------------------------------------------------------------------------- | -------------- |
| `no-debugger`       | `debugger` statements in JavaScript and TypeScript                                 | On             |
| `no-console-log`    | `console.log` and `console.debug`, except in tests, `scripts/`, `bin/` and `cli.*` | On, as warning |
| `no-ts-ignore`      | `@ts-ignore` and `@ts-nocheck` (`@ts-expect-error` is fine)                        | On, as warning |
| `todo-needs-ticket` | `TODO` or `FIXME` without a ticket such as `ABC-123` or `#42`                      | On, as warning |

**Size limits**

| Rule                      | Stops                                                     | Default |
| ------------------------- | --------------------------------------------------------- | ------- |
| `max-file-lines`          | Code files over 300 lines                                 | Off     |
| `max-component-lines`     | `.jsx`, `.tsx`, `.vue` and `.svelte` files over 200 lines | Off     |
| `max-function-complexity` | Functions with a complexity over 10                       | Off     |

**Git and docs**

| Rule                    | Stops                                                                       | Default |
| ----------------------- | --------------------------------------------------------------------------- | ------- |
| `no-conflict-markers`   | Leftover `<<<<<<<` and `>>>>>>>` lines                                      | On      |
| `commit-names-ticket`   | A commit message whose first line has no ticket, such as `ABC-123` or `#42` | Off     |
| `changelog-with-source` | Changing `src/` without updating `CHANGELOG.md`                             | Off     |

The rules that are off depend on the project, so switch them on yourself. List them under `enabled`, and switch on-by-default rules off under `disabled`:

```yaml
enabled: [max-file-lines, commit-names-ticket]
disabled: [no-console-log]
```

`enabled` needs rulewarden 0.2.0 or later: run `npm install --save-dev rulewarden@latest` in a repo that uses an older version. To switch everything on at once, run `npx rulewarden rules all-on`. If a built-in limit doesn't fit your project, switch it off and write your own rule with a different limit, such as a `metric` rule with `max: 500`.

## Writing your own rules

Everything lives in `rulewarden.yaml` at the root of the repo:

```yaml
version: 1
defaults: recommended # the built-in rules; `none` leaves them out
disabled: [no-debugger] # built-in rules you switched off
enabled: [max-file-lines] # built-in rules that are off by default, switched on
rules: # your own rules
  - id: no-axios
    type: import
    forbid: [axios]
    message: Use the built-in fetch.
```

Every rule has an `id` (lowercase letters, digits and dashes) and a `type`. These settings work on every type:

| Setting       | Meaning                                                                                 |
| ------------- | --------------------------------------------------------------------------------------- |
| `severity`    | `error` (default) stops the commit; `warning` is reported but lets it through           |
| `message`     | Shown with each violation and to agents, so they know how to fix it. Write it as a fix. |
| `description` | Why the rule exists, for people and agents reading the rules                            |
| `include`     | Only check files matching these globs                                                   |
| `exclude`     | Skip files matching these globs                                                         |
| `enabled`     | `false` keeps the rule in the file but switched off                                     |
| `applies_to`  | `agents` checks only changes made by an AI agent (default: `everyone`)                  |

## Rule types, with examples

### path

Stops changes to files that must not change. `allow_change` lists the kinds of change that are still fine: `added`, `modified`, `deleted`, `renamed`.

```yaml
- id: migrations
  type: path
  forbid: ["db/migrations/**"]
  allow_change: [added] # new migrations are fine, edits to old ones are not
  message: Add a new migration instead of editing one that has already run.
```

### pattern

Stops added lines that match a regular expression, or a built-in set with `preset: secrets` or `preset: conflict-markers`.

```yaml
- id: no-internal-hosts
  type: pattern
  regex: ["internal\\.example\\.com"]
  message: Read the host from config instead of hard-coding it.
```

### import

Checks imports, `require()` and `import()` in JavaScript and TypeScript. `forbid` stops new imports of a package; `require` makes each matching file import one.

```yaml
- id: no-axios
  type: import
  forbid: [axios]
  message: Use the built-in fetch.

- id: no-db-in-ui
  type: import
  include: ["src/components/**"]
  forbid: ["pg", "@prisma/client"]
  message: Components call the API; only src/server talks to the database.
```

### call

Stops calls such as `console.log` or `eval` on added lines.

```yaml
- id: no-console
  type: call
  forbid: [console.log, eval]
  exclude: ["scripts/**"]
  message: Use the logger in src/log.ts.
```

### filename

New and renamed files must have a name matching the pattern.

```yaml
- id: kebab-case-files
  type: filename
  include: ["src/**"]
  pattern: "^[a-z0-9.-]+$"
  message: Name files in kebab-case, such as user-profile.ts.
```

### pair

When a file matching `when` changes, its partner must change too. `{dir}`, `{name}` and `{ext}` come from the changed file.

```yaml
- id: tests
  type: pair
  when: "src/**/*.ts"
  exclude: ["**/*.test.ts"]
  require: "{dir}/{name}.test.ts"
  severity: warning
  message: Update or add the test next to the file you changed.
```

### metric

Limits file length (`lines`) or function complexity (`complexity`).

```yaml
- id: small-files
  type: metric
  metric: lines
  max: 400
  include: ["src/**"]
  message: Split this file into smaller modules.
```

### dependency

Checks packages newly added to `package.json`. `deny` blocks some; `allow` permits only the ones listed.

```yaml
- id: approved-packages
  type: dependency
  deny: [moment, lodash]
  message: Use date-fns and native array methods.
```

### commit

Commit message subjects must match the pattern. Commits only exist in a range, so this rule runs with `check --base`, as in CI.

```yaml
- id: commit-style
  type: commit
  pattern: "^(feat|fix|docs|chore|refactor|test)(\\(.+\\))?: .+"
  message: "Start the subject with a type, such as fix: handle empty carts."
```

## Rules for agents only

Rules with `applies_to: agents`, such as the built-in `protect-ci`, run only on an AI agent's changes, so people can still edit CI and the rule files. A change counts as an agent's when:

1. The check runs inside an agent. Claude Code sets `CLAUDECODE=1`; for any other agent, set `RULEWARDEN_AGENT=<name>` in its environment.
2. A commit has the agent's `Co-authored-by` trailer, or an author such as `Copilot` or `… (aider)`.
3. The branch is named `claude/…`, `copilot/…`, `cursor/…` or `codex/…`.

```yaml
- id: agents-no-lockfile
  type: path
  applies_to: agents
  forbid: [package-lock.json]
  message: Ask a person to update dependencies.
```

## In CI

The hook can be skipped with `git commit --no-verify`; CI cannot. GitHub Actions:

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0 # the check needs the history since the base branch
- uses: actions/setup-node@v4
  with:
    node-version: 22
- run: npm ci
- run: npx rulewarden check --base origin/${{ github.base_ref }}
```

Any CI works the same way: fetch enough history, then run `rulewarden check --base <branch>`. Use `--format json` to feed the results to other tools.

## Inside the agent: MCP server

[`@abishek-0412/rulewarden-mcp`](https://www.npmjs.com/package/@abishek-0412/rulewarden-mcp) lets an agent read the rules before it edits a file and check its own changes before it finishes, so it fixes problems before the hook has to stop it.

```sh
claude mcp add rulewarden -- npx -y @abishek-0412/rulewarden-mcp
```

Setup for Cursor, Codex and other agents is on its [npm page](https://www.npmjs.com/package/@abishek-0412/rulewarden-mcp).

## Existing hooks and husky

`rulewarden hook install` never overwrites a pre-commit hook another tool wrote. If you already have one, for example from husky, add this line to it:

```sh
npx rulewarden check --staged
```

The hook Rulewarden installs runs the project's own copy from `node_modules`, then a global install (`npm install -g rulewarden`). It never downloads code at commit time.

## FAQ

**Does it replace my linter?** No. Linters check code style everywhere; Rulewarden checks the repo-level rules you would otherwise write in `AGENTS.md`: what may change, what may be imported, what must come with tests, and what agents may touch.

**Will it fail on old code?** No. Checks look only at what changed: added lines, changed files and new commits.

**What if `rulewarden.yaml` was written by a newer version?** A setting or built-in rule id this version doesn't know is ignored, and `rulewarden check` says so at the top of its report. Everything else is still checked. Update rulewarden to use the new setting.

**Does it call an AI model?** No. Every check is deterministic and runs offline.

**Can people still edit CI and the rule files?** Yes. `protect-ci` and `protect-agent-rules` apply only to agents' changes.

**Is my secret printed in the report?** No. Secrets are shown with only their first four characters.

## Security

- Git runs with argument lists, never a shell; refs that look like options are refused.
- No network calls; the hook never downloads code at commit time.
- Published from GitHub Actions with [npm provenance](https://docs.npmjs.com/generating-provenance-statements).

Report a problem: [SECURITY.md](https://github.com/Abishek-0412/Rulewarden/blob/main/SECURITY.md).

## Packages

| Package                                                                                            | What it is                                             |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [`rulewarden`](https://www.npmjs.com/package/rulewarden)                                           | The command line tool and git hook (this package)      |
| [`@abishek-0412/rulewarden-mcp`](https://www.npmjs.com/package/@abishek-0412/rulewarden-mcp)       | The MCP server for agents                              |
| [`@abishek-0412/rulewarden-core`](https://www.npmjs.com/package/@abishek-0412/rulewarden-core)     | The checks engine, for building your own integration   |
| [`@abishek-0412/rulewarden-config`](https://www.npmjs.com/package/@abishek-0412/rulewarden-config) | The `rulewarden.yaml` format and comment-keeping edits |

Source and issues: [github.com/Abishek-0412/Rulewarden](https://github.com/Abishek-0412/Rulewarden). License: MIT.
