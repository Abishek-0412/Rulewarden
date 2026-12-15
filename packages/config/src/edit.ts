import { type Document, isMap, isScalar, isSeq } from 'yaml';
import { ConfigError } from './errors.js';
import { describeIssue, parseDoc, validate } from './parse.js';
import { BUILTIN_IDS, RECOMMENDED } from './recommended.js';
import { type ConfigFile, Rule, type RuleInput } from './schema.js';

export type Change =
  | { kind: 'toggle'; id: string; enabled: boolean }
  | { kind: 'add'; rule: RuleInput }
  | { kind: 'update'; id: string; rule: RuleInput }
  | { kind: 'remove'; id: string }
  /** Switches every rule on: built-in ones, including those off by default, and the repo's own. */
  | { kind: 'all-on' };

type Handler<K extends Change['kind']> = (doc: Document, config: ConfigFile, change: Extract<Change, { kind: K }>) => void;

function cleanRule(input: RuleInput): Rule {
  const parsed = Rule.safeParse(input);
  if (!parsed.success) throw new ConfigError(`Rule: ${describeIssue(parsed.error)}`);
  return parsed.data;
}

/** id and type first; values equal to the defaults left out, so the file stays short. */
function compact(rule: Rule): Record<string, unknown> {
  const { id, type, enabled, severity, applies_to, ...rest } = rule;
  return {
    id,
    type,
    ...rest,
    ...(severity !== 'error' && { severity }),
    ...(applies_to !== 'everyone' && { applies_to }),
    ...(!enabled && { enabled }),
  };
}

function ownIndex(doc: Document, id: string): number {
  if (BUILTIN_IDS.has(id)) throw new ConfigError(`${id} is a built-in rule; it can only be switched on or off`);
  const rules = doc.get('rules');
  const index = isSeq(rules) ? rules.items.findIndex((item) => isMap(item) && item.get('id') === id) : -1;
  if (index < 0) throw new ConfigError(`There is no rule ${id}`);
  return index;
}

function assertFree(config: ConfigFile, id: string, except?: string): void {
  if (id === except) return;
  if (BUILTIN_IDS.has(id) || config.rules.some((r) => r.id === id)) throw new ConfigError(`A rule named ${id} already exists`);
}

/** Appends to a list in block style, creating the list if needed. */
function append(doc: Document, key: string, value: unknown): void {
  const seq = doc.get(key);
  if (!isSeq(seq)) {
    doc.set(key, doc.createNode([value]));
    return;
  }
  seq.flow = key === 'disabled' || key === 'enabled';
  seq.add(doc.createNode(value));
}

const indexIn = (doc: Document, key: string, id: string): number => {
  const seq = doc.get(key);
  return isSeq(seq) ? seq.items.findIndex((item) => isScalar(item) && item.value === id) : -1;
};

/** Removes `id` from a list; an `enabled` list left empty is removed, so older versions still read the file. */
function drop(doc: Document, key: string, id: string): void {
  const index = indexIn(doc, key, id);
  if (index < 0) return;
  doc.deleteIn([key, index]);
  const seq = doc.get(key);
  if (key === 'enabled' && isSeq(seq) && seq.items.length === 0) doc.delete(key);
}

function toggleBuiltin(doc: Document, config: ConfigFile, id: string, enabled: boolean): void {
  if (config.defaults !== 'recommended') throw new ConfigError('Built-in rules are off for this repo (defaults: none)');
  const onByDefault = RECOMMENDED.find((b) => b.rule.id === id)?.on ?? true;
  if (enabled) {
    drop(doc, 'disabled', id);
    if (!onByDefault && indexIn(doc, 'enabled', id) < 0) append(doc, 'enabled', id);
  } else {
    drop(doc, 'enabled', id);
    if (onByDefault && indexIn(doc, 'disabled', id) < 0) append(doc, 'disabled', id);
  }
}

const toggle: Handler<'toggle'> = (doc, config, { id, enabled }) => {
  if (BUILTIN_IDS.has(id)) return toggleBuiltin(doc, config, id, enabled);
  const path = ['rules', ownIndex(doc, id), 'enabled'];
  if (enabled) doc.deleteIn(path);
  else doc.setIn(path, false);
};

const add: Handler<'add'> = (doc, config, change) => {
  const rule = cleanRule(change.rule);
  assertFree(config, rule.id);
  append(doc, 'rules', compact(rule));
};

const update: Handler<'update'> = (doc, config, change) => {
  const index = ownIndex(doc, change.id);
  const rule = cleanRule(change.rule);
  assertFree(config, rule.id, change.id);
  doc.setIn(['rules', index], doc.createNode(compact(rule)));
};

const remove: Handler<'remove'> = (doc, _config, { id }) => {
  doc.deleteIn(['rules', ownIndex(doc, id)]);
};

const allOn: Handler<'all-on'> = (doc, config) => {
  if (config.defaults === 'recommended') for (const b of RECOMMENDED) toggleBuiltin(doc, config, b.rule.id, true);
  for (const rule of config.rules) if (!rule.enabled) doc.deleteIn(['rules', ownIndex(doc, rule.id), 'enabled']);
};

const HANDLERS: { [K in Change['kind']]: Handler<K> } = { toggle, add, update, remove, 'all-on': allOn };

/**
 * Applies one change and returns the new file text. Comments and the order of
 * everything else are kept, and the result is checked before it is returned.
 */
export function editConfig(text: string, change: Change): string {
  const doc = parseDoc(text);
  (HANDLERS[change.kind] as Handler<typeof change.kind>)(doc, validate(doc.toJS()), change as never);
  const out = doc.toString({ lineWidth: 0 });
  validate(parseDoc(out).toJS());
  return out;
}
