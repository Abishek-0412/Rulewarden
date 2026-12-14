#!/usr/bin/env bash
# Runs the same steps as .github/workflows/ci.yml from a clean state. Run before every commit.
set -euo pipefail
rm -rf packages/*/dist
npm ci --no-audit --no-fund
npm run lint
npm run build
npm run typecheck
npm test
npm run test:pack
npm audit --audit-level=high
echo 'ci-local: all CI steps pass.'
