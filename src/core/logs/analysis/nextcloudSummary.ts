import type { LogEntry } from '../parsers/types';

export interface NextcloudExceptionGroup {
  app: string | null;
  exception: string;
  count: number;
  firstLine: number;
}
export interface NextcloudSummary {
  events: number;
  warnings: number;
  errors: number;
  affectedApps: number;
  unlistedAppEvents: number;
  undated: number;
  groups: NextcloudExceptionGroup[];
  omittedExceptions: number;
}

const MAX_TRACKED = 500;
const TOP_GROUPS = 12;

/** Full-file counts with bounded ranking memory; no request IDs or paths retained here. */
export class NextcloudAggregator {
  private events = 0;
  private warnings = 0;
  private errors = 0;
  private undated = 0;
  private readonly apps = new Set<string>();
  private unlistedAppEvents = 0;
  private readonly groups = new Map<string, NextcloudExceptionGroup>();
  private omitted = 0;

  add(entry: LogEntry): void {
    this.events++;
    if (!entry.timestamp) this.undated++;
    if (entry.level === 'WARNING') this.warnings++;
    else if (entry.level === 'ERROR' || entry.level === 'FATAL') this.errors++;
    else return;

    const app = typeof entry.metadata.app === 'string' ? entry.metadata.app : null;
    if (app && !this.apps.has(app)) {
      if (this.apps.size < MAX_TRACKED) this.apps.add(app);
      else this.unlistedAppEvents++;
    }

    const exception = entry.metadata.exceptionClass;
    if (typeof exception !== 'string') return;
    const key = JSON.stringify([app, exception]);
    const current = this.groups.get(key);
    if (current) current.count++;
    else if (this.groups.size < MAX_TRACKED)
      this.groups.set(key, { app, exception, count: 1, firstLine: entry.lineNumber });
    else this.omitted++;
  }

  result(): NextcloudSummary {
    const groups = [...this.groups.values()].sort((a, b) => b.count - a.count || a.firstLine - b.firstLine);
    return {
      events: this.events, warnings: this.warnings, errors: this.errors, undated: this.undated,
      affectedApps: this.apps.size, unlistedAppEvents: this.unlistedAppEvents,
      groups: groups.slice(0, TOP_GROUPS).map(group => ({ ...group })),
      omittedExceptions: this.omitted + groups.slice(TOP_GROUPS).reduce((sum, group) => sum + group.count, 0),
    };
  }
}
