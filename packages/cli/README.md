# rulewarden

Turns the rules you give AI coding agents into checks that run on every commit.

```sh
npm install --save-dev rulewarden
npx rulewarden init           # rulewarden.yaml with the built-in rules on
npx rulewarden hook install   # check every commit
npx rulewarden check --working
```

Built-in rules stop secrets, `.env` files, merge conflict markers and `debugger` statements, and stop AI agents from editing CI or their own rule files. Add your own rules for paths, patterns, imports, calls, file names, test pairing, size, complexity, dependencies and commit messages.

Full guide: https://github.com/Abishek-0412/Rulewarden
