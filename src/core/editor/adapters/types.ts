import type { LogEntry, LogParser } from '../../logs/parsers/types';

/** CSS token kind, optionally derived from a regex match (e.g. severity). */
export interface EditorSyntaxRule {
  readonly pattern: RegExp;
  readonly kind: string | ((match: RegExpMatchArray) => string);
}

/** A problem's stable identifier, display name and highlight expression. */
export interface EditorProblemPattern {
  readonly id: string;
  readonly label: string;
  readonly test: RegExp;
}

/** Format-specific interpretation used by the shared editor engine. */
export interface EditorAdapter {
  readonly format: string;
  readonly parser: LogParser;
  readonly syntax: readonly EditorSyntaxRule[];
  readonly problems: readonly EditorProblemPattern[];
  /** Return the same primary problem identifier as the format's analysis engine. */
  classifyProblem(entry: LogEntry): string | null;
}
