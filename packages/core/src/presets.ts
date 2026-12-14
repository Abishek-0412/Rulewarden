/** Built-in pattern sets. Secrets are matched by well-known token shapes, to keep false alarms low. */
export const PRESETS = {
  secrets: [
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bgh[pousr]_[A-Za-z0-9]{36,}\b/,
    /\bgithub_pat_[A-Za-z0-9_]{50,}\b/,
    /\bglpat-[A-Za-z0-9_-]{20,}\b/,
    /\bxox[abpr]-[A-Za-z0-9-]{10,}\b/,
    /\bsk-ant-[A-Za-z0-9_-]{20,}\b/,
    /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/,
    /\b[rs]k_live_[A-Za-z0-9]{20,}\b/,
    /\bAIza[0-9A-Za-z_-]{35}\b/,
    /\bnpm_[A-Za-z0-9]{36}\b/,
    /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY( BLOCK)?-----/,
    /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
    /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:(?!\$\{)[^/\s@]{3,}@/i,
  ],
  'conflict-markers': [/^(?:<{7}|>{7}|\|{7})(?: |$)/],
} satisfies Record<string, RegExp[]>;

export type PresetName = keyof typeof PRESETS;
