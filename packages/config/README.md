# @abishek-0412/rulewarden-config

The `rulewarden.yaml` format for [Rulewarden](https://github.com/Abishek-0412/Rulewarden): the rule schema, the built-in rules, and edits that keep the file's comments.

```ts
import { editConfig, listRules, parseConfig, starterConfig } from '@abishek-0412/rulewarden-config';

let text = starterConfig();
text = editConfig(text, { kind: 'toggle', id: 'no-debugger', enabled: false });
text = editConfig(text, { kind: 'add', rule: { id: 'no-axios', type: 'import', forbid: ['axios'] } });
listRules(parseConfig(text)); // built-in rules (toggle only) and your own
```

`@abishek-0412/rulewarden-config/node` adds `readConfig` and `writeConfig`, which refuses to save over a file that changed since it was read.
