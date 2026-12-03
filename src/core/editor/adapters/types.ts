import type { LogEntry, LogParser } from '../../logs/parsers/types';

/** Format-specific interpretation used by the shared editor engine. */
export interface EditorAdapter {
  readonly format: string;
  readonly parser: LogParser;
  /** Return the same primary problem identifier as the format's analysis engine. */
  classifyProblem(entry: LogEntry): string | null;
}
