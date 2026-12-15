import { z } from 'zod';

/** The name of the file each repo keeps its rules in. */
export const CONFIG_FILE = 'rulewarden.yaml';

const MAX_RULES = 200;
const MAX_LIST = 100;

const text = (max: number) => z.string().min(1).max(max);
const list = (item: z.ZodType<string>) => z.array(item).max(MAX_LIST);
const glob = text(500);

/** A regular expression written as a string; it must compile. */
const regex = text(1000).refine((s) => {
  try {
    new RegExp(s, 'u');
    return true;
  } catch {
    return false;
  }
}, 'is not a valid regular expression');

export const RuleId = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/, 'use lowercase letters, digits and dashes (max 64)');

export const Severity = z.enum(['error', 'warning']);
export type Severity = z.infer<typeof Severity>;

export const ChangeKind = z.enum(['added', 'modified', 'deleted', 'renamed']);

const common = {
  id: RuleId,
  enabled: z.boolean().default(true),
  severity: Severity.default('error'),
  /** Shown with each violation, and to agents, so they know how to fix it. */
  message: text(500).optional(),
  description: text(500).optional(),
  /** Only check files matching these globs (default: all). */
  include: list(glob).optional(),
  exclude: list(glob).optional(),
  /** `agents`: only commits made by an AI agent are checked. */
  applies_to: z.enum(['everyone', 'agents']).default('everyone'),
};

const PathRule = z.strictObject({
  ...common,
  type: z.literal('path'),
  /** Files that must not be changed. */
  forbid: list(glob).min(1),
  /** Kinds of change that are still allowed, e.g. [added] for "new migrations only". */
  allow_change: list(ChangeKind).optional(),
});

const PatternRule = z
  .strictObject({
    ...common,
    type: z.literal('pattern'),
    /** Regular expressions checked against added lines. */
    regex: list(regex).optional(),
    /** A built-in pattern set. */
    preset: z.enum(['secrets', 'conflict-markers']).optional(),
  })
  .refine((r) => (r.regex?.length ?? 0) > 0 || r.preset, 'needs regex or preset');

const ImportRule = z
  .strictObject({
    ...common,
    type: z.literal('import'),
    forbid: list(text(200)).optional(),
    require: list(text(200)).optional(),
  })
  .refine((r) => (r.forbid?.length ?? 0) + (r.require?.length ?? 0) > 0, 'needs forbid or require');

const CallRule = z.strictObject({
  ...common,
  type: z.literal('call'),
  /** Calls such as console.log or eval. */
  forbid: list(text(200)).min(1),
});

const FilenameRule = z.strictObject({
  ...common,
  type: z.literal('filename'),
  /** The file's base name must match this. */
  pattern: regex,
});

const PairRule = z.strictObject({
  ...common,
  type: z.literal('pair'),
  /** When a file matching this glob changes… */
  when: glob,
  /** …this file must change too. {dir} and {name} come from the changed file. */
  require: text(500),
});

const MetricRule = z.strictObject({
  ...common,
  type: z.literal('metric'),
  metric: z.enum(['lines', 'complexity']),
  max: z.number().int().min(1).max(100_000),
});

const DependencyRule = z
  .strictObject({
    ...common,
    type: z.literal('dependency'),
    /** Packages that must not be added. */
    deny: list(text(200)).optional(),
    /** If set, only these packages may be added. */
    allow: list(text(200)).optional(),
  })
  .refine((r) => (r.deny?.length ?? 0) + (r.allow?.length ?? 0) > 0, 'needs deny or allow');

const CommitRule = z.strictObject({
  ...common,
  type: z.literal('commit'),
  /** Each commit message must match this. */
  pattern: regex,
});

export const Rule = z.discriminatedUnion('type', [
  PathRule,
  PatternRule,
  ImportRule,
  CallRule,
  FilenameRule,
  PairRule,
  MetricRule,
  DependencyRule,
  CommitRule,
]);
export type Rule = z.infer<typeof Rule>;
export type RuleInput = z.input<typeof Rule>;
export type RuleType = Rule['type'];

export const RULE_TYPES = Rule.options.map((o) => o.shape.type.value) as RuleType[];

/** Unknown top-level keys are dropped (and reported), so a file written by a newer version still loads. */
export const ConfigFile = z.object({
  version: z.literal(1),
  /** `recommended` turns on the built-in rules; `none` leaves them out. */
  defaults: z.enum(['recommended', 'none']).default('recommended'),
  /** Built-in rules that are switched off. */
  disabled: z.array(RuleId).max(MAX_RULES).default([]),
  /** Built-in rules that are off by default and switched on here. */
  enabled: z.array(RuleId).max(MAX_RULES).default([]),
  /** The repo's own rules. */
  rules: z.array(Rule).max(MAX_RULES).default([]),
});
export type ConfigFile = z.infer<typeof ConfigFile> & {
  /** What was ignored while reading the file, such as a setting from a newer version. */
  notices?: string[];
};
