import type { LogEntry } from '../parsers/types';
import { REDIS_ROLES, REDIS_LEVELS } from '../parsers/redisServer.parser';

export const REDIS_TOPICS = {
  persistence: 'Persistencia RDB / AOF',
  replication: 'Replicación y sincronización',
  availability: 'Arranque y disponibilidad',
  memory: 'Avisos de memoria',
  sentinel: 'Sentinel / failover',
} as const;
export type RedisTopic = keyof typeof REDIS_TOPICS;

// Recognize explicit native server messages, not arbitrary keywords or INFO metrics.
const topicPatterns: ReadonlyArray<[RedisTopic, RegExp]> = [
  ['memory', /^(?:WARNING (?:Memory overcommit must be enabled|overcommit_memory is set to 0|you have Transparent Huge Pages)|Can't save in background: fork: Cannot allocate memory)/u],
  ['persistence', /^(?:Background saving (?:started|terminated)|DB saved on disk|Background append only file rewriting|Background AOF rewrite|AOF rewrite child|RDB:|Loading RDB produced by version|Done loading RDB|Error moving temp DB file)/u],
  ['replication', /^(?:Connection with (?:primary|master) lost|Connecting to MASTER |MASTER <-> REPLICA sync:|MASTER <-> SLAVE sync:|Full resync from master:|Partial resynchronization|Successful partial resynchronization|Replica .* asks for synchronization)/u],
  ['availability', /^(?:Ready to accept connections(?: |$)|Server initialized(?:$| )|Redis is starting|User requested shutdown|Redis is now ready to exit)/u],
  ['sentinel', /^(?:\+sdown|-sdown|\+odown|-odown|\+switch-master|\+failover-state-[a-z-]+|\+try-failover|\+elected-leader) /u],
];
export function redisTopic(entry: LogEntry): RedisTopic | undefined {
  return topicPatterns.find(([topic, pattern]) => (topic !== 'sentinel' || entry.metadata.role === 'X') && pattern.test(entry.message))?.[0];
}

// Native server.c debug sample (also accepts historical "slaves" wording).
export function redisMemorySample(entry: LogEntry) {
  if (entry.level !== 'DEBUG' && entry.level !== 'VERBOSE') return null;
  if (entry.metadata.role !== 'M' && entry.metadata.role !== 'S') return null;
  const match = /^(\d+) clients connected \((\d+) (?:replicas|slaves)\), (\d+) bytes in use$/u.exec(entry.message);
  if (!match) return null;
  const [clients, replicas, bytes] = match.slice(1).map(Number);
  if (![clients, replicas, bytes].every(Number.isSafeInteger)) return null;
  return { clients, replicas, bytes, line: entry.lineNumber, pid: String(entry.metadata.pid), timestamp: entry.timestamp ?? '' };
}
export type RedisMemorySample = NonNullable<ReturnType<typeof redisMemorySample>>;
export interface RedisTopicGroup { topic: RedisTopic; count: number; warnings: number }
export interface RedisGroup { name: string; count: number; warnings: number; firstLine: number }
export interface RedisServerSummary {
  events: number;
  levels: Record<(typeof REDIS_LEVELS)[keyof typeof REDIS_LEVELS], number>;
  roles: RedisGroup[];
  processes: RedisGroup[];
  omittedProcesses: number;
  recognized: number;
  memorySamples: number;
  latestMemory: RedisMemorySample | null;
  peakMemory: RedisMemorySample | null;
  topics: RedisTopicGroup[];
  recentTopics: Array<{ line: number; topic: RedisTopic; level: string; timestamp: string; message: string; pid: string; role: string }>;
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
  private recognized = 0;
  private memorySamples = 0;
  private latestMemory: RedisMemorySample | null = null;
  private peakMemory: RedisMemorySample | null = null;
  private topics = new Map<RedisTopic, RedisTopicGroup>();
  private recentTopics: RedisServerSummary['recentTopics'] = [];

  add(entry: LogEntry) {
    this.events++;
    const level = entry.level as keyof RedisServerSummary['levels'];
    this.levels[level]++;
    count(this.roles, String(entry.metadata.role), entry, Object.keys(REDIS_ROLES).length);
    if (!count(this.processes, String(entry.metadata.pid), entry, 500)) this.omittedProcesses++;
    const sample = redisMemorySample(entry);
    if (sample) {
      this.memorySamples++;
      this.latestMemory = sample;
      if (!this.peakMemory || sample.bytes > this.peakMemory.bytes) this.peakMemory = sample;
    }
    const topic = redisTopic(entry);
    if (topic) {
      this.recognized++;
      const group = this.topics.get(topic) ?? { topic, count: 0, warnings: 0 };
      group.count++;
      if (entry.level === 'WARNING') group.warnings++;
      this.topics.set(topic, group);
      if (entry.timestamp) {
        this.recentTopics.push({ topic, level: entry.level, line: entry.lineNumber, timestamp: entry.timestamp,
          message: entry.message.slice(0, 512), pid: String(entry.metadata.pid), role: String(entry.metadata.role) });
        if (this.recentTopics.length > 10) this.recentTopics.shift();
      }
    }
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
      omittedProcesses: this.omittedProcesses, recognized: this.recognized,
      memorySamples: this.memorySamples, latestMemory: this.latestMemory, peakMemory: this.peakMemory,
      topics: (Object.keys(REDIS_TOPICS) as RedisTopic[]).map(topic => this.topics.get(topic) ?? {topic,count:0,warnings:0}),
      recentTopics: [...this.recentTopics].reverse(),
      latestWarnings: [...this.latestWarnings].reverse(),
    };
  }
}
