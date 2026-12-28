import { isPhpError } from '../parsers/phpError.parser';
import type { LogEntry } from '../parsers/types';
import { PhpErrorDiagnostics, type PhpErrorDiagnosticsSummary } from './phpErrorDiagnostics';

export interface PhpErrorGroup { name: string; count: number; errors: number; firstLine: number }
export interface PhpErrorSummary {
  diagnostics: PhpErrorDiagnosticsSummary;
  events: number;
  errors: number;
  warnings: number;
  deprecated: number;
  eventsWithTrace: number;
  truncatedTraceEvents: number;
  unresolvedTimezones: number;
  levels: PhpErrorGroup[];
  files: PhpErrorGroup[];
  exceptions: PhpErrorGroup[];
  omittedFiles: number;
  omittedExceptions: number;
  latestErrors: Array<{ line: number; level: string; timestamp: string | null; message: string; endLine: number; sourceFile: string | null; sourceLine: number | null; exception: string | null }>;
}

class Ranking {
  private groups = new Map<string, PhpErrorGroup>();
  omitted = 0;
  add(name: unknown, entry: LogEntry, error: boolean) {
    if (typeof name !== 'string' || name.length === 0) return;
    if (name.length > 512 || /[\r\n\t]/u.test(name) || (!this.groups.has(name) && this.groups.size >= 500)) {
      this.omitted++;
      return;
    }
    const group = this.groups.get(name);
    if (group) {
      group.count++;
      if (error) group.errors++;
    } else {
      this.groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: entry.lineNumber });
    }
  }
  result(): PhpErrorGroup[] {
    return [...this.groups.values()].sort((a,b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine).slice(0, 12);
  }
}

/** Full-file event counts, no severities inferred from the diagnostic message. */
export class PhpErrorAggregator {
  events = 0;
  private readonly diagnostics = new PhpErrorDiagnostics();
  private errors = 0;
  private warnings = 0;
  private deprecated = 0;
  private eventsWithTrace = 0;
  private truncatedTraceEvents = 0;
  private unresolvedTimezones = 0;
  private levels = new Ranking();
  private files = new Ranking();
  private exceptions = new Ranking();
  private latestErrors: PhpErrorSummary['latestErrors'] = [];

  add(entry: LogEntry, physicalLines: number) {
    this.events++;
    this.diagnostics.add(entry);
    const error = isPhpError(entry.level);
    if (error) this.errors++;
    if (entry.level === 'Warning') this.warnings++;
    if (entry.level === 'Deprecated') this.deprecated++;
    if (physicalLines > 1) this.eventsWithTrace++;
    if (entry.metadata.traceTruncated) this.truncatedTraceEvents++;
    if (!entry.timestamp?.endsWith('Z')) this.unresolvedTimezones++;
    this.levels.add(entry.level, entry, error);
    this.files.add(entry.metadata.sourceFile, entry, error);
    this.exceptions.add(entry.metadata.exceptionClass, entry, error);
    if (error) {
      this.latestErrors.push({ line: entry.lineNumber, level: entry.level, timestamp: entry.timestamp,
        message: entry.message.slice(0, 512),
        endLine: typeof entry.metadata.endLineNumber === 'number' ? entry.metadata.endLineNumber : entry.lineNumber,
        sourceFile: typeof entry.metadata.sourceFile === 'string' ? entry.metadata.sourceFile.slice(0,512) : null,
        sourceLine: typeof entry.metadata.sourceLine === 'number' ? entry.metadata.sourceLine : null,
        exception: typeof entry.metadata.exceptionClass === 'string' ? entry.metadata.exceptionClass.slice(0,256) : null });
      if (this.latestErrors.length > 10) this.latestErrors.shift();
    }
  }

  result(): PhpErrorSummary {
    return { diagnostics: this.diagnostics.result(), events: this.events, errors: this.errors, warnings: this.warnings, deprecated: this.deprecated,
      eventsWithTrace: this.eventsWithTrace, truncatedTraceEvents: this.truncatedTraceEvents,
      unresolvedTimezones: this.unresolvedTimezones, levels: this.levels.result(), files: this.files.result(),
      exceptions: this.exceptions.result(), omittedFiles: this.files.omitted, omittedExceptions: this.exceptions.omitted,
      latestErrors: this.latestErrors.slice().reverse() };
  }
}
