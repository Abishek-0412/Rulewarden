# Rulewarden

**Turns the rules you give AI coding agents into checks that run on every commit.**

A rule in `AGENTS.md` or `CLAUDE.md` is a request: agents follow it most of the time, then quietly break it. Rulewarden writes the important rules down as checks in `rulewarden.yaml` and runs them in a git hook, in CI, and inside the agent's own loop, so a broken rule stops the commit with a message the agent can read and fix.

```text
✖ .env  no-env-files  Do not commit .env files. Commit a .env.example without real values instead.
✖ src/app.ts:2  no-debugger  Remove the debugger statement.  (debugger;)

Rulewarden: 2 errors, 0 warnings · 14 rules checked · changes by agent
Fix the errors above, then commit again.
```

## Quick start

```sh
npm install --save-dev rulewarden
npx rulewarden init           # creates rulewarden.yaml with the built-in rules on
npx rulewarden hook install   # checks every commit
```

Commit `rulewarden.yaml`. From now on a commit that breaks an active rule is stopped.

| Command                                 | What it does                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `rulewarden init`                       | Create `rulewarden.yaml` with the built-in rules on                                         |
| `rulewarden check`                      | Check staged changes (the default)                                                          |
| `rulewarden check --working`            | Check all uncommitted changes, new files included                                           |
| `rulewarden check --base main`          | Check the commits since `main` (for CI); add `--format json` for a report                   |
| `rulewarden rules`                      | List the rules by category and whether each is on                                           |
| `rulewarden rules all-on`               | Switch every rule on, including those off by default                                        |
| `rulewarden hook install` / `uninstall` | Add or remove the pre-commit hook (follows `core.hooksPath`; never overwrites another hook) |

Exit codes: `0` all good (warnings allowed), `1` a rule with severity `error` was broken, `2` the check could not run.

## Built-in rules

Twenty rules come built in, in six categories. They can be switched on or off, but not edited or removed.

| Category         | On by default                                                                         | Off by default (depend on the project)                             |
| ---------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Security         | `no-secrets`, `no-env-files`, `no-unsafe-html` (warning)                              |                                                                    |
| Agent guardrails | `protect-agent-rules`, `protect-ci`, `agents-keep-migrations` (agents only)           |                                                                    |
| Tests            | `no-focused-tests`; `agents-no-skipped-tests`, `agents-keep-test-files` (agents only) | `tests-beside-source`                                              |
| Code quality     | `no-debugger`; `no-console-log`, `no-ts-ignore`, `todo-needs-ticket` (warnings)       |                                                                    |
| Size limits      |                                                                                       | `max-file-lines`, `max-component-lines`, `max-function-complexity` |
| Git and docs     | `no-conflict-markers`                                                                 | `commit-names-ticket`, `changelog-with-source`                     |

Switch rules off under `disabled`, switch off-by-default rules on under `enabled`, or run `npx rulewarden rules all-on`. What each rule checks is on the [rulewarden](https://www.npmjs.com/package/rulewarden#built-in-rules) page.

## rulewarden.yaml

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
  - id: migrations
    type: path
    forbid: ["db/migrations/**"]
    allow_change: [added] # new migrations are fine, edits are not
  - id: tests
    type: pair
    when: "src/**/*.ts"
    exclude: ["**/*.test.ts"]
    require: "{dir}/{name}.test.ts"
    severity: warning
```

Every rule has an `id`, a `type`, and optionally `severity` (`error` or `warning`), `message`, `description`, `include` / `exclude` globs, `enabled: false`, and `applies_to: agents` to check only changes made by an AI agent.

| Type         | Checks                                                | Settings                                                     |
| ------------ | ----------------------------------------------------- | ------------------------------------------------------------ |
| `path`       | Changes to forbidden files                            | `forbid`, `allow_change` (added, modified, deleted, renamed) |
| `pattern`    | Added lines matching a pattern                        | `regex`, or `preset: secrets` / `conflict-markers`           |
| `import`     | Imports, `require()` and `import()` in JS/TS          | `forbid` (on added lines), `require` (in each matching file) |
| `call`       | Calls such as `console.log` or `eval` on added lines  | `forbid`                                                     |
| `filename`   | Names of new and renamed files                        | `pattern`                                                    |
| `pair`       | A file changing without its partner, such as its test | `when`, `require` (`{dir}`, `{name}`, `{ext}`)               |
| `metric`     | File length or function complexity                    | `metric: lines` or `complexity`, `max`                       |
| `dependency` | Packages newly added to `package.json`                | `deny`, `allow`                                              |
| `commit`     | Commit message subjects                               | `pattern`                                                    |

Checks look only at what changed, so a repo with old violations can adopt Rulewarden today. They are deterministic: no AI runs at check time.

## Which changes come from an agent

Rules with `applies_to: agents` (such as `protect-ci`) run only for an AI agent's changes. A change counts as an agent's when:

1. The check runs inside an agent: Claude Code sets `CLAUDECODE=1`, or set `RULEWARDEN_AGENT=<name>` yourself.
2. A commit has the agent's `Co-authored-by` trailer, or an author such as `Copilot` or `… (aider)`.
3. The branch is named `claude/…`, `copilot/…`, `cursor/…` or `codex/…`.

People can still edit CI and the rule files.

## Inside the agent: MCP server

[`@abishek-0412/rulewarden-mcp`](packages/mcp) lets an agent read the rules before it edits a file and check its own changes before it finishes. Its tools are read-only: `list_rules`, `get_rules_for_file`, `check_changes` and `explain_rule`.

Claude Code:

```sh
claude mcp add rulewarden -- npx -y @abishek-0412/rulewarden-mcp
```

Cursor (`.cursor/mcp.json`) and other agents that use `mcpServers`:

```json
{ "mcpServers": { "rulewarden": { "command": "npx", "args": ["-y", "@abishek-0412/rulewarden-mcp"] } } }
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.rulewarden]
command = "npx"
args = ["-y", "@abishek-0412/rulewarden-mcp", "--repo", "/path/to/your/repo"]
```

The server uses the git repo it is started in; `--repo <folder>` picks another.

## In CI

```yaml
- run: npx rulewarden check --base origin/${{ github.base_ref }}
```

Fetch enough history first (`actions/checkout` with `fetch-depth: 0`).

## Packages

| Package                                              | What it is                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| [`rulewarden`](packages/cli)                         | The command line tool and git hook                                        |
| [`@abishek-0412/rulewarden-mcp`](packages/mcp)       | The MCP server for agents                                                 |
| [`@abishek-0412/rulewarden-core`](packages/core)     | The checks engine                                                         |
| [`@abishek-0412/rulewarden-config`](packages/config) | The `rulewarden.yaml` format, built-in rules and comment-preserving edits |

## Security

- Git runs with argument lists, never a shell; refs that look like options are refused.
- No network calls; the hook never downloads code at commit time.
- The MCP server is read-only, keeps paths inside the repo, and returns rule text as data.
- Secrets are reported with only their first four characters.

See [SECURITY.md](SECURITY.md) to report a problem.

## License

MIT
