import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  // Packages import each other from source, so tests never run against a stale build.
  resolve: {
    alias: [
      { find: /^@abishek-0412\/rulewarden-config\/node$/, replacement: src('./packages/config/src/node.ts') },
      { find: /^@abishek-0412\/rulewarden-config$/, replacement: src('./packages/config/src/index.ts') },
      { find: /^@abishek-0412\/rulewarden-core$/, replacement: src('./packages/core/src/index.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['packages/*/test/**/*.test.ts'],
    // Many tests create real git repos; starting git is slow on Windows runners.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
