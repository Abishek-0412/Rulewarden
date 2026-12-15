import { type Document, parseDocument } from 'yaml';
import type { z } from 'zod';
import { ConfigError } from './errors.js';
import { BUILTIN_IDS } from './recommended.js';
import { CONFIG_FILE, ConfigFile } from './schema.js';

const MAX_TEXT = 256 * 1024;

/** Turns the first schema issue into `field: message`. */
export function describeIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.join('.') || 'file'}: ${issue.message}` : 'invalid';
}

/** Parses YAML, keeping comments so edits can write them back. */
export function parseDoc(text: string): Document {
  if (text.length > MAX_TEXT) throw new ConfigError(`${CONFIG_FILE} is larger than 256 KB`);
  const doc = parseDocument(text, { prettyErrors: false, uniqueKeys: true });
  const error = doc.errors[0];
  if (error) throw new ConfigError(`${CONFIG_FILE}: ${error.message.split('\n')[0]}`);
  return doc;
}

const UPDATE = 'it is ignored; a newer version of Rulewarden may have written it';

/** Settings and built-in rule ids this version does not know: reported, never fatal, so older hooks keep working. */
function unknownParts(raw: unknown, config: ConfigFile): string[] {
  const known = new Set(Object.keys(ConfigFile.shape));
  const keys = raw && typeof raw === 'object' ? Object.keys(raw).filter((k) => !known.has(k)) : [];
  const ids = (['disabled', 'enabled'] as const).flatMap((key) =>
    config[key].filter((id) => !BUILTIN_IDS.has(id)).map((id) => `${key}: ${id} is not a built-in rule`),
  );
  return [...keys.map((k) => `${k} is not a setting`), ...ids].map((what) => `${CONFIG_FILE}: ${what}; ${UPDATE}`);
}

/** Checks the shape, then the rules that need the whole file: unique ids, known built-ins. */
export function validate(raw: unknown): ConfigFile {
  const parsed = ConfigFile.safeParse(raw);
  if (!parsed.success) throw new ConfigError(`${CONFIG_FILE}: ${describeIssue(parsed.error)}`);
  const config: ConfigFile = parsed.data;
  const seen = new Set<string>();
  for (const { id } of config.rules) {
    if (BUILTIN_IDS.has(id)) throw new ConfigError(`${CONFIG_FILE}: rule ${id}: this id belongs to a built-in rule`);
    if (seen.has(id)) throw new ConfigError(`${CONFIG_FILE}: rule ${id} appears twice`);
    seen.add(id);
  }
  const notices = unknownParts(raw, config);
  return notices.length > 0 ? { ...config, notices } : config;
}

/** Reads and checks the text of a rulewarden.yaml. */
export const parseConfig = (text: string): ConfigFile => validate(parseDoc(text).toJS());
