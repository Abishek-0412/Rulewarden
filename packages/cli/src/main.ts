import { check } from './commands/check.js';
import { hook } from './commands/hook.js';
import { init } from './commands/init.js';
import { rules } from './commands/rules.js';
import { type Command, EXIT, type Io } from './io.js';

export { EXIT, type Io } from './io.js';

const HELP = `Rulewarden: turns the rules you give AI coding agents into checks.

Usage: rulewarden <command>

  init                    Create rulewarden.yaml with the built-in rules on
  check [--staged]        Check staged changes (the default)
  check --working         Check all uncommitted changes, new files included
  check --base <ref> [--head <ref>]
                          Check the commits from <ref> to HEAD (for CI)
        [--format text|json]
  rules                   List the rules by category and whether each is on
  rules all-on            Switch every rule on, including those off by default
  hook install            Check every commit with a git pre-commit hook
  hook uninstall          Remove that hook
`;

const COMMANDS: Record<string, Command> = { init, check, rules, hook };

/** Runs one command and returns the exit code; errors become a message, never a stack trace. */
export async function main(argv: string[], io: Io): Promise<number> {
  const [name, ...args] = argv;
  const command = name ? COMMANDS[name] : undefined;
  if (!command) {
    const asked = name === undefined || name === 'help' || name === '--help';
    (asked ? io.out : io.err)(HELP);
    return asked ? EXIT.ok : EXIT.failed;
  }
  try {
    return await command(args, io);
  } catch (e) {
    io.err(`rulewarden: ${e instanceof Error ? e.message : String(e)}`);
    return EXIT.failed;
  }
}
