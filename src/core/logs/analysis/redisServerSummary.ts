import type { LogEntry } from '../parsers/types';
import { REDIS_ROLES, REDIS_LEVELS } from '../parsers/redisServer.parser';

export interface RedisGroup { name: string; count: number; warnings: number; firstLine: number }
export interface RedisServerSummary {
  events: number;
  levels: Record<(typeof REDIS_LEVELS)[keyof typeof REDIS_LEVELS], number>;
  roles: RedisGroup[];
  processes: RedisGroup[];
  omittedProcesses: number;
  latestWarnings: Array<{ line: number; timestamp: string; message: string; role: string; pid: string }>;
}

function count(groups: Map<string, RedisGroup>, name: string, entry: LogEntry, limit: number): boolean {
  const found = groups.get(name);
  if (found) {
    found.count++;
    if (entry.level === 'WARNING') found.warnings++;
  } else {
    if (groups.size >= limit) return false;
    groups.set(name, { name, count: 1, warnings: entry.level === 'WARNING' ? 1 : 0, firstLine: entry.lineNumber });
  }
  return true;
}

function ranked(groups: Map<string, RedisGroup>, limit: number): RedisGroup[] {
  return [...groups.values()].sort((a, b) => b.count - a.count || a.firstLine - b.firstLine).slice(0, limit);
}

export class RedisServerAggregator {
  private events = 0;
  private levels: RedisServerSummary['levels'] = { DEBUG: 0, VERBOSE: 0, NOTICE: 0, WARNING: 0 };
  private roles = new Map<string, RedisGroup>();
  private processes = new Map<string, RedisGroup>();
  private latestWarnings: RedisServerSummary['latestWarnings'] = [];
  private omittedProcesses = 0;

  add(entry: LogEntry) {
    this.events++;
    const level = entry.level as keyof RedisServerSummary['levels'];
    this.levels[level]++;
    count(this.roles, String(entry.metadata.role), entry, Object.keys(REDIS_ROLES).length);
    if (!count(this.processes, String(entry.metadata.pid), entry, 500)) this.omittedProcesses++;
    if (entry.level === 'WARNING' && entry.timestamp) {
      this.latestWarnings.push({
        line: entry.lineNumber, timestamp: entry.timestamp, message: entry.message.slice(0, 512),
        role: String(entry.metadata.role), pid: String(entry.metadata.pid),
      });
      if (this.latestWarnings.length > 10) this.latestWarnings.shift();
    }
  }

  result(): RedisServerSummary {
    return {
      events: this.events, levels: { ...this.levels }, roles: ranked(this.roles, 4), processes: ranked(this.processes, 12),
      omittedProcesses: this.omittedProcesses, latestWarnings: [...this.latestWarnings].reverse(),
    };
  }
}
