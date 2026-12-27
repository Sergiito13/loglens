import type { LogEntry } from '../parsers/types';
import { NEXTCLOUD_LEVELS } from '../parsers/nextcloud.parser';

export interface NextcloudExceptionGroup {
  app: string | null;
  exception: string;
  count: number;
  firstLine: number;
}
export interface NextcloudBreakdown {
  name: string;
  count: number;
  warnings: number;
  errors: number;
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
  levels: NextcloudBreakdown[];
  apps: NextcloudBreakdown[];
  omittedApps: number;
  requests: NextcloudBreakdown[];
  omittedRequestEvents: number;
  missingApps: number;
  missingRequests: number;
  latestErrors: { line: number; level: string; timestamp: string; app: string | null; exception: string | null }[];
}

const MAX_TRACKED = 500;
const TOP_GROUPS = 12;
const isError = (entry: LogEntry) => entry.level === 'ERROR' || entry.level === 'FATAL';

class Breakdown {
  private rows = new Map<string, NextcloudBreakdown>();
  omitted = 0;
  add(name: string, entry: LogEntry) {
    let row = this.rows.get(name);
    if (!row) {
      if (this.rows.size >= MAX_TRACKED) { this.omitted++; return; }
      row = { name, count: 0, errors: 0, warnings: 0, firstLine: entry.lineNumber };
      this.rows.set(name, row);
    }
    row.count++;
    if (isError(entry)) row.errors++;
    if (entry.level === 'WARNING') row.warnings++;
  }
  result(incidentsOnly = false) {
    const rows = [...this.rows.values()].filter(row => !incidentsOnly || row.errors + row.warnings > 0)
      .sort((a, b) => b.errors - a.errors || b.warnings - a.warnings || b.count - a.count || a.firstLine - b.firstLine);
    return { rows: rows.slice(0, TOP_GROUPS), omitted: this.omitted + rows.slice(TOP_GROUPS).reduce((sum, row) => sum + row.count, 0) };
  }
}

/** Full-file counts with bounded ranking memory; only exact native fields are correlated. */
export class NextcloudAggregator {
  private events = 0;
  private warnings = 0;
  private errors = 0;
  private undated = 0;
  private readonly apps = new Set<string>();
  private unlistedAppEvents = 0;
  private readonly groups = new Map<string, NextcloudExceptionGroup>();
  private omitted = 0;
  private readonly levels = new Breakdown();
  private readonly appRows = new Breakdown();
  private readonly requestRows = new Breakdown();
  private missingApps = 0;
  private missingRequests = 0;
  private readonly latestErrors: NextcloudSummary['latestErrors'] = [];

  add(entry: LogEntry): void {
    this.events++;
    if (!entry.timestamp) this.undated++;
    const app = typeof entry.metadata.app === 'string' ? entry.metadata.app : null;
    const reqId = typeof entry.metadata.reqId === 'string' ? entry.metadata.reqId : null;
    const exception = typeof entry.metadata.exceptionClass === 'string' ? entry.metadata.exceptionClass : null;
    this.levels.add(entry.level, entry);
    if (app) this.appRows.add(app, entry); else this.missingApps++;
    if (reqId) this.requestRows.add(reqId, entry); else this.missingRequests++;
    if (entry.level === 'WARNING') this.warnings++;
    else if (isError(entry)) {
      this.errors++;
      if (entry.timestamp) {
        this.latestErrors.push({ line: entry.lineNumber, level: entry.level, timestamp: entry.timestamp, app, exception });
        this.latestErrors.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
        if (this.latestErrors.length > 6) this.latestErrors.pop();
      }
    } else return;

    if (app && !this.apps.has(app)) {
      if (this.apps.size < MAX_TRACKED) this.apps.add(app);
      else this.unlistedAppEvents++;
    }
    if (exception === null) return;
    const key = JSON.stringify([app, exception]);
    const current = this.groups.get(key);
    if (current) current.count++;
    else if (this.groups.size < MAX_TRACKED)
      this.groups.set(key, { app, exception, count: 1, firstLine: entry.lineNumber });
    else this.omitted++;
  }

  result(): NextcloudSummary {
    const groups = [...this.groups.values()].sort((a, b) => b.count - a.count || a.firstLine - b.firstLine);
    const apps = this.appRows.result(), requests = this.requestRows.result(true);
    return {
      events: this.events, warnings: this.warnings, errors: this.errors, undated: this.undated,
      affectedApps: this.apps.size, unlistedAppEvents: this.unlistedAppEvents,
      groups: groups.slice(0, TOP_GROUPS).map(group => ({ ...group })),
      omittedExceptions: this.omitted + groups.slice(TOP_GROUPS).reduce((sum, group) => sum + group.count, 0),
      levels: this.levels.result().rows.sort((a,b) => NEXTCLOUD_LEVELS.indexOf(a.name as typeof NEXTCLOUD_LEVELS[number]) - NEXTCLOUD_LEVELS.indexOf(b.name as typeof NEXTCLOUD_LEVELS[number])),
      apps: apps.rows, omittedApps: apps.omitted, requests: requests.rows, omittedRequestEvents: requests.omitted,
      missingApps: this.missingApps, missingRequests: this.missingRequests, latestErrors: [...this.latestErrors],
    };
  }
}
