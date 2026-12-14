/** Where a command reads and writes, so tests can run commands in memory. */
export interface Io {
  cwd: string;
  env: NodeJS.ProcessEnv;
  out: (text: string) => void;
  err: (text: string) => void;
}

/** Exit codes: 0 all good, 1 a rule with severity error was broken, 2 the command could not run. */
export const EXIT = { ok: 0, broken: 1, failed: 2 } as const;

export type Command = (args: string[], io: Io) => Promise<number>;
