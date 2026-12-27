import { isMongoError } from '../parsers/mongodbJson.parser';
import type { LogEntry } from '../parsers/types';
import { LatencyHistogram } from './LatencyHistogram';

export interface MongoGroup { name: string; count: number; errors: number; firstLine: number }
export interface MongoError { line: number; timestamp: string; level: string; message: string }
export interface MongoSlowQuery { line: number; timestamp: string; durationMs: number; namespace: string | null; context: string; plan?: string; docsExamined?: number; keysExamined?: number; returned?: number }
export interface MongoSummary {
  events: number;
  errors: number;
  warnings: number;
  levels: MongoGroup[];
  components: MongoGroup[];
  contexts: MongoGroup[];
  omittedContexts: number;
  missingContexts: number;
  omittedComponents: number;
  errorIds: MongoGroup[];
  slowNamespaces: MongoGroup[];
  slowPlans: MongoGroup[];
  omittedErrorIds: number;
  omittedNamespaces: number;
  omittedPlans: number;
  missingNamespaces: number;
  missingPlans: number;
  slowQueries: number;
  timedSlowQueries: number;
  slowP95Ms: number | null;
  slowMaxMs: number | null;
  slowest: MongoSlowQuery[];
  latestErrors: MongoError[];
}

const MAX_GROUPS = 500;
const MAX_RECENT = 10;
const GROUP_CHARS = 512;

function ordered(groups: Map<string, MongoGroup>): MongoGroup[] {
  return [...groups.values()].sort((a, b) => b.errors - a.errors || b.count - a.count || a.firstLine - b.firstLine);
}

function addGroup(groups: Map<string, MongoGroup>, name: string, entry: LogEntry, error: boolean): boolean {
  if (!name || name.length > GROUP_CHARS || /[\r\n\t]/u.test(name)) return false;
  const existing = groups.get(name);
  if (existing) { existing.count++; if (error) existing.errors++; }
  else {
    if (groups.size >= MAX_GROUPS) return false;
    groups.set(name, { name, count: 1, errors: error ? 1 : 0, firstLine: entry.lineNumber });
  }
  return true;
}

export class MongodbAggregator {
  private events = 0;
  private errors = 0;
  private warnings = 0;
  private slowQueries = 0;
  private omittedContexts = 0;
  private missingContexts = 0;
  private readonly levels = new Map<string, MongoGroup>();
  private readonly components = new Map<string, MongoGroup>();
  private readonly contexts = new Map<string, MongoGroup>();
  private readonly latestErrors: MongoError[] = [];
  private readonly slowest: MongoSlowQuery[] = [];
  private readonly latency = new LatencyHistogram();
  private omittedComponents = 0;
  private readonly errorIds = new Map<string, MongoGroup>();
  private readonly slowNamespaces = new Map<string, MongoGroup>();
  private readonly slowPlans = new Map<string, MongoGroup>();
  private omittedErrorIds = 0;
  private omittedNamespaces = 0;
  private omittedPlans = 0;
  private missingNamespaces = 0;
  private missingPlans = 0;

  add(entry: LogEntry): void {
    this.events++;
    const error = isMongoError(entry.level);
    if (error) this.errors++;
    if (entry.level === 'WARNING') this.warnings++;
    addGroup(this.levels, entry.level, entry, error);
    const { component, context, namespace, slowQuery, durationMillis, eventId, planSummary, docsExamined, keysExamined, nreturned } = entry.metadata;
    if (error && typeof eventId === 'number' && !addGroup(this.errorIds,String(eventId),entry,true)) this.omittedErrorIds++;
    if (typeof component === 'string' && !addGroup(this.components, component, entry, error)) this.omittedComponents++;
    if (typeof context !== 'string' || !context) this.missingContexts++;
    else if (!addGroup(this.contexts, context, entry, error)) this.omittedContexts++;
    if (error && entry.timestamp) {
      this.latestErrors.push({ line: entry.lineNumber, timestamp: entry.timestamp, level: entry.level, message: entry.message.slice(0, GROUP_CHARS) });
      this.latestErrors.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.line - a.line);
      if (this.latestErrors.length > MAX_RECENT) this.latestErrors.pop();
    }
    if (slowQuery !== true) return;
    this.slowQueries++;
    if (typeof namespace !== 'string' || namespace === '') this.missingNamespaces++;
    else if (!addGroup(this.slowNamespaces,namespace,entry,false)) this.omittedNamespaces++;
    if (typeof planSummary !== 'string' || planSummary === '') this.missingPlans++;
    else if (!addGroup(this.slowPlans,planSummary,entry,false)) this.omittedPlans++;
    if (typeof durationMillis !== 'number' || !entry.timestamp) return;
    this.latency.add(durationMillis);
    this.slowest.push({ line: entry.lineNumber, timestamp: entry.timestamp, durationMs: durationMillis,
      namespace: typeof namespace === 'string' ? namespace.slice(0, GROUP_CHARS) : null,
      context: typeof context === 'string' ? context.slice(0, GROUP_CHARS) : '',
      ...(typeof planSummary === 'string' ? {plan:planSummary.slice(0,GROUP_CHARS)} : {}),
      ...(typeof docsExamined === 'number' ? {docsExamined} : {}),
      ...(typeof keysExamined === 'number' ? {keysExamined} : {}),
      ...(typeof nreturned === 'number' ? {returned:nreturned} : {}) });
    this.slowest.sort((a, b) => b.durationMs - a.durationMs || a.line - b.line);
    if (this.slowest.length > MAX_RECENT) this.slowest.pop();
  }

  result(): MongoSummary {
    return { events: this.events, errors: this.errors, warnings: this.warnings,
      levels: ordered(this.levels), components: ordered(this.components).slice(0, 12), contexts: ordered(this.contexts).slice(0, 12),
      omittedContexts: this.omittedContexts, missingContexts: this.missingContexts, omittedComponents: this.omittedComponents, slowQueries: this.slowQueries,
      timedSlowQueries: this.latency.samples, slowP95Ms: this.latency.p95(), slowMaxMs: this.latency.samples ? this.latency.max : null,
      errorIds: ordered(this.errorIds).slice(0,10), slowNamespaces: ordered(this.slowNamespaces).slice(0,10),
      slowPlans: ordered(this.slowPlans).slice(0,10), omittedErrorIds:this.omittedErrorIds,
      omittedNamespaces:this.omittedNamespaces, omittedPlans:this.omittedPlans,
      missingNamespaces:this.missingNamespaces, missingPlans:this.missingPlans,
      slowest: this.slowest, latestErrors: this.latestErrors };
  }
}
