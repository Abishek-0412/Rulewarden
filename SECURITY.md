# Security

## Reporting a vulnerability

Please report security problems privately through GitHub: **Security → Report a vulnerability** on https://github.com/Abishek-0412/Rulewarden. Do not open a public issue. You will get a reply within a week.

## Design guarantees

- Git is run with argument lists, never through a shell. Refs that could be read as options are refused.
- Rulewarden makes no network calls. The pre-commit hook runs the installed copy and never downloads code.
- The MCP server has only read-only tools, keeps every path inside the repo, and returns rule text as data with control characters removed.
- Secrets found by `no-secrets` are reported with only their first four characters.
- Releases are published from GitHub Actions with npm provenance.
