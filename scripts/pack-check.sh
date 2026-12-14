#!/usr/bin/env bash
# Packs every package, installs the tarballs into an empty project (as npm users get them),
# and runs the CLI, the hook and the MCP server from there.
set -euo pipefail
root=$(pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

for pkg in config core cli mcp; do npm pack --silent --workspace "packages/$pkg" --pack-destination "$work" >/dev/null; done
cd "$work"
git init -q -b main project
cd project
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "$work"/rulewarden-config-*.tgz "$work"/rulewarden-core-*.tgz "$work"/rulewarden-[0-9]*.tgz "$work"/rulewarden-mcp-*.tgz
printf 'node_modules/\n' > .gitignore

npx --no-install rulewarden init | grep -q 'Created rulewarden.yaml'
npx --no-install rulewarden hook install >/dev/null
git add . && env -u CLAUDECODE git -c user.name=ci -c user.email=ci@example.com commit -q -m init

printf 'debugger;\n' > app.js
git add app.js
if env -u CLAUDECODE git -c user.name=ci -c user.email=ci@example.com commit -q -m bad 2>/dev/null; then
  echo 'pack-check: the hook let a broken commit through' >&2
  exit 1
fi

node "$root/scripts/mcp-smoke.mjs" "$work/project" | grep -q 'no-debugger'
echo 'pack-check: packages install, the hook blocks a broken commit, and the MCP server answers.'
