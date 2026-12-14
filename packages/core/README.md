# @abishek-0412/rulewarden-core

The checks engine behind [Rulewarden](https://github.com/Abishek-0412/Rulewarden): reads staged changes, the working tree or a commit range from git, and runs the rules in `rulewarden.yaml`.

```ts
import { check, formatText } from '@abishek-0412/rulewarden-core';

const report = await check({ repoRoot: process.cwd(), scope: { staged: true } });
console.log(formatText(report));
```

Scopes: `{ staged: true }`, `{ working: true }`, `{ base: 'main', head?: 'HEAD' }`.
