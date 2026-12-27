import type { LogEntry } from '../parsers/types';

const MAX_GROUPS = 1000;
const TOP_GROUPS = 10;
const MAX_RECENT = 10;

export const isApacheFailure = (level: string): boolean =>
  level === 'error' || level === 'crit' || level === 'alert' || level === 'emerg';

export const APACHE_LEVELS = ['emerg', 'alert', 'crit', 'error', 'warn', 'notice', 'info', 'debug', 'trace1', 'trace2', 'trace3', 'trace4', 'trace5', 'trace6', 'trace7', 'trace8'] as const;
export type ApacheLevel = typeof APACHE_LEVELS[number];
export const isApacheCritical = (level: string): boolean => level === 'emerg' || level === 'alert' || level === 'crit';
export const apacheServerHour = (timestamp: string | null): number => timestamp ? Number(timestamp.slice(11, 13)) : Number.NaN;

type Group = { name: string; count: number };
type Ranking = { groups: Group[]; omittedEvents: number };
type Recent = { line: number; level: string; message: string; module: string; code: string | null };

export interface ApacheErrorDashboardSummary {
  failures: number;
  critical: number;
  levels: Partial<Record<ApacheLevel, number>>;
  failureHours: number[];
  warnings: number;
  codes: Ranking;
  modules: Ranking;
  recent: Recent[];
}

class BoundedRanking {
  private counts = new Map<string, number>();
  private omittedEvents = 0;

  add(key: string) {
    const count = this.counts.get(key);
    if (count !== undefined || this.counts.size < MAX_GROUPS) {
      this.counts.set(key, (count ?? 0) + 1);
    } else {
      this.omittedEvents++;
    }
  }

  result(): Ranking {
    return {
      groups: Array.from(this.counts, ([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en')).slice(0, TOP_GROUPS),
      omittedEvents: this.omittedEvents,
    };
  }
}

export class ApacheErrorDashboardAggregator {
  private failures = 0;
  private critical = 0;
  private levels: Partial<Record<ApacheLevel, number>> = {};
  private failureHours = Array<number>(24).fill(0);
  private warnings = 0;
  private codes = new BoundedRanking();
  private modules = new BoundedRanking();
  private recent: Recent[] = [];

  add(entry: LogEntry) {
    const level = entry.level as ApacheLevel;
    this.levels[level] = (this.levels[level] ?? 0) + 1;
    if (isApacheCritical(level)) this.critical++;
    if (entry.level === 'warn') this.warnings++;
    if (!isApacheFailure(entry.level)) return;
    this.failures++;
    const hour = apacheServerHour(entry.timestamp);
    if (Number.isInteger(hour) && hour >= 0 && hour < 24) this.failureHours[hour]++;
    const { code, module } = entry.metadata;
    if (typeof code === 'string') this.codes.add(code);
    if (typeof module !== 'string') return;
    this.modules.add(module.toLowerCase());
    if (this.recent.length >= MAX_RECENT) this.recent.shift();
    this.recent.push({ line: entry.lineNumber, level: entry.level, message: entry.message.slice(0, 512),
      module, code: typeof code === 'string' ? code : null });
  }

  result(): ApacheErrorDashboardSummary {
    return {
      failures: this.failures,
      critical: this.critical,
      levels: { ...this.levels },
      failureHours: [...this.failureHours],
      warnings: this.warnings,
      modules: this.modules.result(),
      codes: this.codes.result(),
      recent: this.recent.slice().reverse(),
    };
  }
}
