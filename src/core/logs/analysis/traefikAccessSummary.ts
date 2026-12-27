import type { LogEntry } from '../parsers/types';

const MAX_GROUPS = 256;
const TOP = 12;
// Histogram bounds in milliseconds; sufficient for a bounded diagnostic estimate.
const LATENCY_BOUNDS = [0, 0.1, 0.5, 1, 2, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750,
  1000, 1500, 2000, 3000, 5000, 10_000, 30_000, 60_000, 120_000, 300_000, 600_000, 3_600_000];

type Latency = { counts: number[]; samples: number; max: number };

function percentile95({ counts, samples, max }: Latency): number | null {
  if (!samples) return null;
  let rank = Math.ceil(samples * 0.95);
  for (let i = 0; i < counts.length; i++) {
    rank -= counts[i];
    if (rank <= 0) return Math.min(LATENCY_BOUNDS[i] ?? max, max);
  }
  return null;
}

export const TRAEFIK_ORIGIN_GROUPS = ['zero','missing','1xx','2xx','3xx','4xx','5xx'] as const;
export type TraefikOriginGroup = (typeof TRAEFIK_ORIGIN_GROUPS)[number];
export function traefikOriginGroup(value: unknown): TraefikOriginGroup {
  return value === 0 ? 'zero' : typeof value === 'number' && value >= 100 && value <= 599
    ? (Math.floor(value / 100) + 'xx') as TraefikOriginGroup : 'missing';
}
export interface TraefikRouterGroup { name: string; requests: number; failures: number; retried: number }
export interface TraefikAccessSummary {
  outcomes: Record<TraefikOriginGroup, { client5xx: number; other: number }>;
  routers: TraefikRouterGroup[];
  omittedRouterRequests: number;
  requests: number;
  client5xx: number;
  proxyOutcome5xx: number;
  noProxyReported: number;
  missingOrigin: number;
  retriedRequests: number;
  services: { name: string; samples: number; p95MsUpperBound: number }[];
  routes: { name: string; failures: number; line: number }[];
  omittedServiceSamples: number;
  omittedRouteFailures: number;
}

export class TraefikAccessAggregator {
  private requests = 0;
  private client5xx = 0;
  private proxyOutcome5xx = 0;
  private noProxyReported = 0;
  private missingOrigin = 0;
  private retriedRequests = 0;
  private omittedServiceSamples = 0;
  private omittedRouteFailures = 0;
  private readonly outcomes = Object.fromEntries(TRAEFIK_ORIGIN_GROUPS.map(key=>[key,{client5xx:0,other:0}])) as TraefikAccessSummary['outcomes'];
  private readonly routers = new Map<string,TraefikRouterGroup>();
  private omittedRouterRequests=0;
  private readonly services = new Map<string, Latency>();
  private readonly routes = new Map<string, { failures: number; line: number }>();

  add(entry: LogEntry) {
    this.requests++;
    const { downstreamStatus, originStatus, service, durationMs, retries, router } = entry.metadata;
    const clientFailure=typeof downstreamStatus==='number'&&downstreamStatus>=500;
    const retried=typeof retries==='number'&&retries>0;
    this.outcomes[traefikOriginGroup(originStatus)][clientFailure?'client5xx':'other']++;
    if (typeof router==='string') {
      let group=this.routers.get(router);
      if(!group&&this.routers.size<MAX_GROUPS){group={name:router,requests:0,failures:0,retried:0};this.routers.set(router,group);}
      if(group){group.requests++;group.failures+=Number(clientFailure);group.retried+=Number(retried);}
      else this.omittedRouterRequests++;
    }
    if (originStatus === undefined) this.missingOrigin++;
    else if (originStatus === 0) this.noProxyReported++;
    else if (typeof originStatus === 'number' && originStatus >= 500) this.proxyOutcome5xx++;
    if (typeof retries === 'number' && retries > 0) this.retriedRequests++;

    if (typeof downstreamStatus === 'number' && downstreamStatus >= 500) {
      this.client5xx++;
      const route = this.routes.get(entry.message);
      if (route) route.failures++;
      else if (this.routes.size < MAX_GROUPS) this.routes.set(entry.message, { failures: 1, line: entry.lineNumber });
      else this.omittedRouteFailures++;
    }

    if (typeof service === 'string' && typeof durationMs === 'number') {
      let latency = this.services.get(service);
      if (!latency) {
        if (this.services.size >= MAX_GROUPS) {
          this.omittedServiceSamples++;
          return;
        }
        latency = { counts: Array<number>(LATENCY_BOUNDS.length + 1).fill(0), samples: 0, max: 0 };
        this.services.set(service, latency);
      }
      const bucket = LATENCY_BOUNDS.findIndex(bound => durationMs <= bound);
      latency.counts[bucket < 0 ? LATENCY_BOUNDS.length : bucket]++;
      latency.samples++;
      latency.max = Math.max(latency.max, durationMs);
    }
  }

  result(): TraefikAccessSummary {
    return {
      outcomes:Object.fromEntries(TRAEFIK_ORIGIN_GROUPS.map(key=>[key,{...this.outcomes[key]}])) as TraefikAccessSummary['outcomes'],
      routers:[...this.routers.values()].sort((a,b)=>b.failures-a.failures||b.retried-a.retried||b.requests-a.requests||a.name.localeCompare(b.name)).slice(0,TOP).map(g=>({...g})),
      omittedRouterRequests:this.omittedRouterRequests,
      requests: this.requests, client5xx: this.client5xx, proxyOutcome5xx: this.proxyOutcome5xx,
      noProxyReported: this.noProxyReported, missingOrigin: this.missingOrigin, retriedRequests: this.retriedRequests,
      services: [...this.services].map(([name, latency]) => ({
        name, samples: latency.samples, p95MsUpperBound: percentile95(latency) ?? 0,
      })).sort((a, b) => b.p95MsUpperBound - a.p95MsUpperBound || b.samples - a.samples || a.name.localeCompare(b.name)).slice(0, TOP),
      routes: [...this.routes].map(([name, route]) => ({ name, ...route }))
        .sort((a, b) => b.failures - a.failures || a.line - b.line).slice(0, TOP),
      omittedServiceSamples: this.omittedServiceSamples, omittedRouteFailures: this.omittedRouteFailures,
    };
  }
}
