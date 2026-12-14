/** A problem with rulewarden.yaml or a requested change, in words a person can act on. */
export class ConfigError extends Error {
  override name = 'ConfigError';
}

/** The file changed after it was read. Read it again and redo the change. */
export class ConflictError extends Error {
  override name = 'ConflictError';
}
