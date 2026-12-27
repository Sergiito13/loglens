import type { LogEntry } from '../parsers/types';
import { isElasticsearchError } from '../parsers/elasticsearchServer.parser';

export interface ElasticsearchGroup { name: string; count: number; errors: number; firstLine: number }
export interface ElasticsearchError { line: number; timestamp: string; level: string; message: string }
type Dimension = 'cluster' | 'node' | 'logger' | 'exceptionType';
export interface ElasticsearchSummary {
  events: number;
  errors: number;
  warnings: number;
  exceptionEvents: number;
  levels: ElasticsearchGroup[];
  groups: Record<Dimension, ElasticsearchGroup[]>;
  omitted: Record<Dimension, number>;
  missing: Record<Dimension, number>;
  latestErrors: ElasticsearchError[];
}
const dimensions = ['cluster', 'node', 'logger', 'exceptionType'] as const;
const MAX_GROUPS = 500;
const MAX_RECENT = 10;
const MAX_GROUP_CHARS = 512;

function rank(groups: Map<string, ElasticsearchGroup>): ElasticsearchGroup[] {
  return [...groups.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine);
}
function add(groups: Map<string, ElasticsearchGroup>, name: string, entry: LogEntry, error: boolean): boolean {
  if (name.length > MAX_GROUP_CHARS || /[\r\n\t]/u.test(name)) return false;
  const group = groups.get(name);
  if (group) {
    group.count++;
    if (error) group.errors++;
  } else {
    if (groups.size >= MAX_GROUPS) return false;
    groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: entry.lineNumber });
  }
  return true;
}

export class ElasticsearchAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private exceptionEvents = 0;
  private readonly levels = new Map<string, ElasticsearchGroup>();
  private readonly groups = {
    cluster: new Map<string, ElasticsearchGroup>(), node: new Map<string, ElasticsearchGroup>(),
    logger: new Map<string, ElasticsearchGroup>(), exceptionType: new Map<string, ElasticsearchGroup>(),
  };
  private readonly omitted = { cluster: 0, node: 0, logger: 0, exceptionType: 0 };
  private readonly missing = { cluster: 0, node: 0, logger: 0, exceptionType: 0 };
  private readonly latestErrors: ElasticsearchError[] = [];

  add(entry: LogEntry): void {
    this.events++;
    const error = isElasticsearchError(entry.level);
    if (error) this.errors++;
    if (entry.level === 'WARN') this.warnings++;
    if (typeof entry.metadata.exceptionType === 'string' && entry.metadata.exceptionType) this.exceptionEvents++;
    add(this.levels, entry.level, entry, error);
    for (const dimension of dimensions) {
      const name = entry.metadata[dimension];
      if (typeof name !== 'string' || !name) this.missing[dimension]++;
      else if (!add(this.groups[dimension], name, entry, error)) this.omitted[dimension]++;
    }
    if (error && entry.timestamp) {
      this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, level: entry.level, message: entry.message.slice(0, MAX_GROUP_CHARS) });
      this.latestErrors.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
      if (this.latestErrors.length > MAX_RECENT) this.latestErrors.pop();
    }
  }

  result(): ElasticsearchSummary {
    return {
      events: this.events, errors: this.errors, warnings: this.warnings, exceptionEvents: this.exceptionEvents,
      levels: rank(this.levels),
      groups: {
        cluster: rank(this.groups.cluster).slice(0, 12), node: rank(this.groups.node).slice(0, 12),
        logger: rank(this.groups.logger).slice(0, 12), exceptionType: rank(this.groups.exceptionType).slice(0, 12),
      },
      omitted: { ...this.omitted }, missing: { ...this.missing }, latestErrors: [...this.latestErrors],
    };
  }
}
