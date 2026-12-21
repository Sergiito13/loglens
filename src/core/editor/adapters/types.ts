import type { LogEntry, LogMetadataValue, LogParser } from '../../logs/parsers/types';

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

/** Display-ready metadata supplied by the selected format. */
export interface EditorInspectorField {
  readonly id: string;
  readonly label: string;
  readonly value: LogMetadataValue | undefined;
  readonly backendEndpoint?: string;
}

export type EditorInspectorAction = {
  readonly id: string;
  readonly label: string;
} & (
  | { readonly query: string; readonly filters?: never }
  | { readonly filters: EditorFilterValues; readonly query?: never }
);

export interface EditorInspection {
  readonly badge?: { readonly label: string; readonly kind: string };
  readonly message: string;
  readonly fields: readonly EditorInspectorField[];
  readonly actions: readonly EditorInspectorAction[];
  readonly sections?: readonly { id: string; label: string; text: string }[];
}

/** Only selected options are serialized to the worker. An absent key means all. */
export type EditorFilterValues = Readonly<Record<string, string>>;

export interface EditorFilterDefinition {
  readonly id: string;
  readonly label: string;
  readonly allLabel: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  /** Validate additional options populated by the analyzed file. */
  readonly acceptsOption?: (value: string) => boolean;
  /** Text filters accept validated user input instead of a fixed list. */
  readonly acceptsText?: (value: string) => boolean;
  /** Evaluate an allowed option against an entry parsed by this adapter. */
  matches(entry: LogEntry, value: string): boolean;
}

/** Format-specific interpretation used by the shared editor engine. */
export interface EditorAdapter {
  readonly format: string;
  readonly parser: LogParser;
  readonly syntax: readonly EditorSyntaxRule[];
  readonly problems: readonly EditorProblemPattern[];
  readonly filters: readonly EditorFilterDefinition[];
  readonly searchParsedMessage?: boolean;
  /** Optional decoded fields to search instead of the serialized source line. */
  searchValues?(entry: LogEntry): readonly (LogMetadataValue | undefined)[];
  /** Return the same primary problem identifier as the format's analysis engine. */
  classifyProblem(entry: LogEntry): string | null;
  inspect(entry: LogEntry): EditorInspection;
}
