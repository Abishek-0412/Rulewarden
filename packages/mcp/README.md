# @abishek-0412/rulewarden-mcp

An MCP server that lets AI coding agents read this repo's [Rulewarden](https://github.com/Abishek-0412/Rulewarden) rules before they edit, and check their own changes before they finish.

```sh
claude mcp add rulewarden -- npx -y @abishek-0412/rulewarden-mcp
```

```json
{ "mcpServers": { "rulewarden": { "command": "npx", "args": ["-y", "@abishek-0412/rulewarden-mcp"] } } }
```

| Tool                 | What it returns                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------- |
| `list_rules`         | Every rule: id, type, severity and what it asks for                                               |
| `get_rules_for_file` | The rules that apply to one file                                                                  |
| `check_changes`      | Violations in uncommitted changes (new files included), staged changes, or commits since a branch |
| `explain_rule`       | Why a rule exists and how to fix a violation                                                      |

All tools are read-only. The server uses the git repo it is started in; pass `--repo <folder>` to choose another.
