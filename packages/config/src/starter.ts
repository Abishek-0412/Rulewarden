import { CONFIG_FILE } from './schema.js';

/** The text of a new rulewarden.yaml, with the built-in rules on. */
export const starterConfig = (): string => `# ${CONFIG_FILE}: the rules Rulewarden checks in this repo.
# Built-in rules are on. Switch one off by adding its id under disabled.
# Add your own rules under rules. See https://github.com/Abishek-0412/Rulewarden
version: 1
defaults: recommended

# Built-in rules you switched off, e.g. [no-debugger]
disabled: []

# Your own rules, e.g.:
#   - id: no-axios
#     type: import
#     forbid: [axios]
#     message: Use the built-in fetch.
rules: []
`;
