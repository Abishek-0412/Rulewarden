import { PRESETS } from '../presets.js';
import type { Checker } from '../types.js';
import { excerpt, violation } from '../violation.js';

/** Lines this long are skipped: minified or generated code, and a guard against slow patterns. */
const MAX_LINE = 4000;

/** Added lines that match a pattern. Secrets are reported with only their first characters. */
export const checkPattern: Checker<'pattern'> = (rule, { files }) => {
  const patterns = [...(rule.regex ?? []).map((r) => new RegExp(r, 'u')), ...(rule.preset ? PRESETS[rule.preset] : [])];
  const redact = rule.preset === 'secrets';
  return files.flatMap((f) =>
    f.added
      .filter(({ text }) => text.length <= MAX_LINE)
      .flatMap(({ line, text }) => {
        const hit = patterns.map((p) => p.exec(text)?.[0]).find((m) => m !== undefined);
        return hit === undefined
          ? []
          : [violation(rule, 'Line matches a forbidden pattern', { file: f.path, line, excerpt: excerpt(hit, redact) })];
      }),
  );
};
