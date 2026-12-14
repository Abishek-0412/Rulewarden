// Fails unless every package has the given version and depends on exactly that version of its siblings.
import { readFileSync } from 'node:fs';

const want = process.argv[2];
const names = ['config', 'core', 'cli', 'mcp'];
const pkgs = names.map((n) => JSON.parse(readFileSync(`packages/${n}/package.json`, 'utf8')));
const siblings = new Set(pkgs.map((p) => p.name));
const problems = pkgs.flatMap((p) => [
  ...(p.version === want ? [] : [`${p.name} is ${p.version}`]),
  ...Object.entries(p.dependencies ?? {})
    .filter(([dep, v]) => siblings.has(dep) && v !== want)
    .map(([dep, v]) => `${p.name} depends on ${dep}@${v}`),
]);
if (problems.length) {
  console.error(`Expected version ${want}:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`All packages are ${want}.`);
