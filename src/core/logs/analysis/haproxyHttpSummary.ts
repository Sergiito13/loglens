import { ErrorWarningTrend, type ErrorWarningSeries } from './errorWarningTrend';
import { LatencyHistogram } from './LatencyHistogram';
import type { LogEntry } from '../parsers/types';

export const HAPROXY_PHASES = ['requestMs', 'queueMs', 'connectMs', 'responseMs', 'activeMs'] as const;
type Phase = typeof HAPROXY_PHASES[number];
export interface HaproxyPhase { samples: number; p95MsUpperBound: number | null; maxMs: number | null }
export interface HaproxyGroup { name: string; count: number; client4xx: number; server5xx: number; firstLine: number }
export interface HaproxyServerGroup extends HaproxyGroup { backend: string; server: string; maxServerQueue: number; maxBackendQueue: number; p95MsUpperBound: number | null; samples: number }
export interface HaproxyHttpSummary {
  trend: ErrorWarningSeries<'wall'> | null;
  requests: number;
  client4xx: number;
  server5xx: number;
  noResponse: number;
  queued: number;
  retried: number;
  partialActive: number;
  statuses: Record<number, number>;
  phases: Record<Phase, HaproxyPhase>;
  frontends: HaproxyGroup[];
  backends: HaproxyGroup[];
  servers: HaproxyServerGroup[];
  terminations: HaproxyGroup[];
  omitted: Record<'frontends' | 'backends' | 'servers' | 'terminations', number>;
  latestFailures: { line: number; timestamp: string; message: string; status: number; backend: string; server: string; termination: string }[];
}
type InternalServer = HaproxyGroup & { backend: string; server: string; maxServerQueue: number; maxBackendQueue: number; latency: LatencyHistogram };
const MAX_GROUPS = 500;
const TOP = 12;

function newGroup(name: string, entry: LogEntry): HaproxyGroup {
  return { name, count: 0, client4xx: 0, server5xx: 0, firstLine: entry.lineNumber };
}
function increment(group: HaproxyGroup, status: number) {
  group.count++;
  if (status >= 400 && status < 500) group.client4xx++;
  if (status >= 500) group.server5xx++;
}
function ranked<T extends HaproxyGroup>(groups: Map<string, T>): T[] {
  return [...groups.values()].sort((a, b) => b.server5xx - a.server5xx || b.count - a.count || a.firstLine - b.firstLine).slice(0, TOP);
}
function addGroup(groups: Map<string, HaproxyGroup>, name: string, entry: LogEntry, status: number): boolean {
  let group = groups.get(name);
  if (!group) {
    if (groups.size === MAX_GROUPS) return false;
    group = newGroup(name, entry);
    groups.set(name, group);
  }
  increment(group, status);
  return true;
}

export class HaproxyHttpAggregator {
  private readonly trend = new ErrorWarningTrend();
  private requests = 0;
  private client4xx = 0;
  private server5xx = 0;
  private noResponse = 0;
  private queued = 0;
  private retried = 0;
  private partialActive = 0;
  private statuses: Record<number, number> = {};
  private phases = Object.fromEntries(HAPROXY_PHASES.map(phase => [phase, new LatencyHistogram()])) as Record<Phase, LatencyHistogram>;
  private frontends = new Map<string, HaproxyGroup>();
  private backends = new Map<string, HaproxyGroup>();
  private servers = new Map<string, InternalServer>();
  private terminations = new Map<string, HaproxyGroup>();
  private omitted = { frontends: 0, backends: 0, servers: 0, terminations: 0 };
  private latestFailures: HaproxyHttpSummary['latestFailures'] = [];

  add(entry: LogEntry) {
    this.requests++;
    const { status, frontend, backend, server, termination, activeMs, activeLowerBoundMs, retries, queueMs, serverQueue, backendQueue } = entry.metadata;
    const code = Number(status);
    if (code === 0) this.noResponse++;
    if (code >= 400 && code < 500) this.client4xx++;
    if (code >= 500) this.server5xx++;
    const time=entry.timestamp?Date.parse(entry.timestamp+'Z'):NaN;
    if(code>=400&&Number.isFinite(time))this.trend.add(time,code>=500?'ERROR':'WARN');
    this.statuses[code] = (this.statuses[code] ?? 0) + 1;
    if (Number(retries) > 0) this.retried++;
    if (Number(queueMs) > 0 || Number(serverQueue) > 0 || Number(backendQueue) > 0) this.queued++;
    if (activeLowerBoundMs !== null) this.partialActive++;
    for (const phase of HAPROXY_PHASES) {
      const ms = entry.metadata[phase];
      if (typeof ms === 'number' && ms >= 0) this.phases[phase].add(ms);
    }
    for (const [dimension, value] of [['frontends', frontend], ['backends', backend], ['terminations', termination]] as const) {
      if (!addGroup(this[dimension], String(value), entry, code)) this.omitted[dimension]++;
    }
    const name = String(backend) + '/' + String(server);
    let group = this.servers.get(name);
    if (!group && this.servers.size < MAX_GROUPS) {
      group = { ...newGroup(name, entry), backend: String(backend), server: String(server),
        maxServerQueue: 0, maxBackendQueue: 0, latency: new LatencyHistogram() };
      this.servers.set(name, group);
    }
    if (group) {
      increment(group, code);
      group.maxServerQueue = Math.max(group.maxServerQueue, Number(serverQueue));
      group.maxBackendQueue = Math.max(group.maxBackendQueue, Number(backendQueue));
      if (typeof activeMs === 'number') group.latency.add(activeMs);
    } else this.omitted.servers++;
    if (code >= 400 && entry.timestamp) {
      this.latestFailures.push({ line: entry.lineNumber, timestamp: entry.timestamp,
        message: entry.message.slice(0, 512), status: code, backend: String(backend), server: String(server), termination: String(termination) });
      if (this.latestFailures.length > 10) this.latestFailures.shift();
    }
  }

  result(): HaproxyHttpSummary {
    return {
      trend:this.trend.result('wall'), requests: this.requests, client4xx: this.client4xx, server5xx: this.server5xx,
      noResponse: this.noResponse, queued: this.queued, retried: this.retried, partialActive: this.partialActive,
      statuses: { ...this.statuses },
      phases: Object.fromEntries(HAPROXY_PHASES.map(phase => {
        const histogram = this.phases[phase];
        return [phase, { samples: histogram.samples, p95MsUpperBound: histogram.p95(), maxMs: histogram.samples ? histogram.max : null }];
      })) as HaproxyHttpSummary['phases'],
      frontends: ranked(this.frontends), backends: ranked(this.backends), terminations: ranked(this.terminations),
      servers: ranked(this.servers).map(({ latency, ...group }) => ({
        ...group, samples: latency.samples, p95MsUpperBound: latency.p95(),
      })),
      omitted: { ...this.omitted }, latestFailures: [...this.latestFailures].reverse(),
    };
  }
}
