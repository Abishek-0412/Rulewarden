# @abishek-0412/rulewarden-config

**The `rulewarden.yaml` format for [Rulewarden](https://www.npmjs.com/package/rulewarden):** the rule schema, the built-in rules, and edits that keep the file's comments and layout.

Use it to read, validate or change a repo's rules from code, for example in an editor, a dashboard or a setup script. The [Keelson](https://github.com/Abishek-0412/Keelson) desktop app's Rulewarden page is built on it.

```sh
npm install @abishek-0412/rulewarden-config
```

## Read and change rules

```ts
import { editConfig, listRules, parseConfig, starterConfig } from '@abishek-0412/rulewarden-config';

let text = starterConfig(); // a new rulewarden.yaml with the built-in rules on

text = editConfig(text, { kind: 'toggle', id: 'no-debugger', enabled: false });
text = editConfig(text, {
  kind: 'add',
  rule: { id: 'no-axios', type: 'import', forbid: ['axios'], message: 'Use the built-in fetch.' },
});

for (const r of listRules(parseConfig(text))) {
  console.log(r.enabled ? 'on ' : 'off', r.id, r.builtin ? '(built in)' : r.type);
}
```

`editConfig` changes only what you ask and keeps everything else in the file, comments included. It throws a `ConfigError` when a change is not valid, such as removing a built-in rule or an id in the wrong format.

| Change                            | Does                                      |
| --------------------------------- | ----------------------------------------- |
| `{ kind: 'toggle', id, enabled }` | Switches a built-in or own rule on or off |
| `{ kind: 'add', rule }`           | Adds an own rule                          |
| `{ kind: 'update', id, rule }`    | Replaces an own rule                      |
| `{ kind: 'remove', id }`          | Removes an own rule                       |
| `{ kind: 'all-on' }`              | Switches every built-in and own rule on   |

Switching on a built-in rule that is off by default adds it to `enabled`; switching it off again removes it, and removes `enabled` once it is empty.

## Read and write the file

`@abishek-0412/rulewarden-config/node` reads and writes `rulewarden.yaml` in a repo:

```ts
import { editConfig, starterConfig } from '@abishek-0412/rulewarden-config';
import { readConfig, writeConfig } from '@abishek-0412/rulewarden-config/node';

const { text, version } = await readConfig(repoRoot); // text is null when there is no file yet
const next = editConfig(text ?? starterConfig(), { kind: 'toggle', id: 'protect-ci', enabled: false });
await writeConfig(repoRoot, next, version);
```

`writeConfig` validates the text, then refuses with a `ConflictError` if the file changed since you read it, so two editors never overwrite each other. It writes to a temporary file and renames it, so a crash never leaves half a file.

## Other exports

| Export               | What it is                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `parseConfig`        | Parses and validates YAML text; throws `ConfigError` with why                                 |
| `listRules`          | Every rule as a view: id, type, severity, on or off, built in, and a built-in rule's category |
| `activeRules`        | Only the rules that will run                                                                  |
| `RECOMMENDED`        | The built-in rules, each with its title, category and whether it is on by default             |
| `CATEGORIES`         | The six categories, in display order                                                          |
| `builtinOn`          | Whether a built-in rule is on in a given config                                               |
| `BUILTIN_IDS`        | Their ids                                                                                     |
| `RULE_TYPES`         | The nine rule types                                                                           |
| `Rule`, `ConfigFile` | The zod schemas, for validating input yourself                                                |
| `CONFIG_FILE`        | `"rulewarden.yaml"`                                                                           |

Every rule type, setting and example is on the [rulewarden](https://www.npmjs.com/package/rulewarden) page.

Source and issues: [github.com/Abishek-0412/Rulewarden](https://github.com/Abishek-0412/Rulewarden). License: MIT.
