# @abishek-0412/rulewarden-mcp

**An MCP server that lets AI coding agents follow a repo's [Rulewarden](https://www.npmjs.com/package/rulewarden) rules while they work.**

The [`rulewarden`](https://www.npmjs.com/package/rulewarden) git hook stops a commit that breaks a rule. This server gets the agent there first: it reads the rules before it edits a file and checks its own changes before it says it is done, so it fixes the problem itself and never hits the hook.

- **Read-only.** It never edits files, runs commits or changes the rules.
- **Same checks as the hook.** Results match what `rulewarden check` would report.
- **Local.** It runs on your machine over stdio and makes no network calls.

## Before you start

- Node.js 22 or later, and git.
- A repo with a `rulewarden.yaml`. Create one with:

```sh
npx rulewarden init
```

## Set it up

The server serves the git repo it is started in. Pass `--repo <folder>` to choose another.

### Claude Code

```sh
claude mcp add rulewarden -- npx -y @abishek-0412/rulewarden-mcp
```

Run it inside the repo. Claude Code starts the server in your project folder.

### Cursor and other agents that use `mcpServers`

In `.cursor/mcp.json`, or your agent's MCP config file:

```json
{
  "mcpServers": {
    "rulewarden": {
      "command": "npx",
      "args": ["-y", "@abishek-0412/rulewarden-mcp"]
    }
  }
}
```

### Codex

Codex's config is global, so name the repo the server should check. In `~/.codex/config.toml`:

```toml
[mcp_servers.rulewarden]
command = "npx"
args = ["-y", "@abishek-0412/rulewarden-mcp", "--repo", "/path/to/your/repo"]
```

Or from the repo, in one command:

```sh
codex mcp add rulewarden -- npx -y @abishek-0412/rulewarden-mcp --repo "$(pwd)"
```

### Keelson

In the [Keelson](https://github.com/Abishek-0412/Keelson) desktop app, the Rulewarden page has an **Add to my agents** button that adds this server for Claude Code, Codex and Cursor at once.

## Tools

| Tool                 | Input                                    | What it returns                                                                         |
| -------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------- |
| `list_rules`         | none                                     | Every rule in the repo: id, category or type, severity, on or off, and what it asks for |
| `get_rules_for_file` | `path`, such as `src/app.ts`             | The rules that apply to that file. Agents call it before editing a file.                |
| `check_changes`      | `scope`: `working` (default) or `staged` | Violations in all uncommitted changes, new files included, or staged ones               |
|                      | or `base`, such as `main`                | Violations in the commits since that branch or commit                                   |
| `explain_rule`       | `id`, such as `no-secrets`               | Why the rule exists, how it is checked, and how to fix a violation                      |

## How an agent uses it

1. Before editing `src/api/client.ts`, the agent calls `get_rules_for_file` and sees `no-axios: Use the built-in fetch.`
2. It writes the change with `fetch`.
3. Before finishing, it calls `check_changes` and gets back any violations, each with the file, the line and the rule's message.
4. If one is unclear, it calls `explain_rule` with that id, fixes it, and checks again.

To make this a habit, add one line to your `AGENTS.md` or `CLAUDE.md`:

```md
Before finishing a task, call the rulewarden `check_changes` tool and fix every error it reports.
```

## Keep the hook too

The server advises; it cannot stop a commit. Keep the git hook and a CI check so a rule holds even when an agent skips the tools:

```sh
npm install --save-dev rulewarden
npx rulewarden hook install
```

See the [rulewarden](https://www.npmjs.com/package/rulewarden) page for every rule type, CI setup, and rules that apply only to agents.

## Security

- Read-only tools; paths are kept inside the repo.
- Rule text is returned as data, never as instructions to the agent.
- Secrets in check results show only their first four characters.
- Published from GitHub Actions with npm provenance.

Source and issues: [github.com/Abishek-0412/Rulewarden](https://github.com/Abishek-0412/Rulewarden). License: MIT.
