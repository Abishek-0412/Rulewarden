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

/** Checks the shape, then the rules that need the whole file: unique ids, known built-ins. */
export function validate(raw: unknown): ConfigFile {
  const parsed = ConfigFile.safeParse(raw);
  if (!parsed.success) throw new ConfigError(`${CONFIG_FILE}: ${describeIssue(parsed.error)}`);
  const config = parsed.data;
  const seen = new Set<string>();
  for (const { id } of config.rules) {
    if (BUILTIN_IDS.has(id)) throw new ConfigError(`${CONFIG_FILE}: rule ${id}: this id belongs to a built-in rule`);
    if (seen.has(id)) throw new ConfigError(`${CONFIG_FILE}: rule ${id} appears twice`);
    seen.add(id);
  }
  for (const key of ['disabled', 'enabled'] as const) {
    const unknown = config[key].find((id) => !BUILTIN_IDS.has(id));
    if (unknown) throw new ConfigError(`${CONFIG_FILE}: ${key}: ${unknown} is not a built-in rule`);
  }
  return config;
}

/** Reads and checks the text of a rulewarden.yaml. */
export const parseConfig = (text: string): ConfigFile => validate(parseDoc(text).toJS());
