import { CONFIG_FILE, starterConfig } from '@abishek-0412/rulewarden-config';
import { readConfig, writeConfig } from '@abishek-0412/rulewarden-config/node';
import { type Command, EXIT } from '../io.js';
import { repoRoot } from '../repo.js';

/** Creates rulewarden.yaml with the built-in rules on. Leaves an existing file alone. */
export const init: Command = async (_args, io) => {
  const root = await repoRoot(io.cwd);
  const { text, version } = await readConfig(root);
  if (text !== null) {
    io.out(`${CONFIG_FILE} already exists.`);
    return EXIT.ok;
  }
  await writeConfig(root, starterConfig(), version);
  io.out(`Created ${CONFIG_FILE} with the built-in rules on.\nNext: rulewarden hook install`);
  return EXIT.ok;
};
