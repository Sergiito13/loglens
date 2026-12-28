import { outcomeFromBits, type AuditOutcome } from '../parsers/linuxAuditd.parser';
import type { LogEntry } from '../parsers/types';
import { LinuxAuditdDiagnostics, type LinuxAuditdDiagnosticsSummary } from './linuxAuditdDiagnostics';

export const MAX_AUDIT_EVENT_GROUPS = 50_000;
const MAX_GROUPS = 500;
export interface AuditRecordGroup { name: string; count: number; firstLine: number }
export interface AuditEventGroup {
  key: string;
  auditId: string;
  host: string | null;
  timestamp: string;
  records: number;
  firstLine: number;
  lastLine: number;
  outcome: AuditOutcome;
}
export interface AuditSummary {
  diagnostics: LinuxAuditdDiagnosticsSummary;
  records: number;
  groupedEvents: number;
  ungroupedRecords: number;
  outcomes: Record<AuditOutcome, number>;
  recordTypes: AuditRecordGroup[];
  hosts: AuditRecordGroup[];
  omittedTypes: number;
  omittedHosts: number;
  recordsWithoutHost: number;
  latestEvents: AuditEventGroup[];
}

class Counter {
  private readonly groups = new Map<string, AuditRecordGroup>();
  omitted = 0;
  add(name: string, line: number) {
    const group = this.groups.get(name);
    if (group) group.count++;
    else if (this.groups.size < MAX_GROUPS) this.groups.set(name, { name, count: 1, firstLine: line });
    else this.omitted++;
  }
  result() {
    return [...this.groups.values()].sort((a, b) => b.count - a.count || a.firstLine - b.firstLine).slice(0, 12);
  }
}

type PendingEvent = AuditEventGroup & { bits: number };
/** A bounded, exact retained set groups interleaved records throughout the file.
 * Once the cap is reached, records from unknown keys remain counted but ungrouped.
 * No eviction/reopening or approximate event counts. */
export class LinuxAuditdAggregator {
  private records = 0;
  private readonly diagnostics=new LinuxAuditdDiagnostics();
  private ungroupedRecords = 0;
  private readonly events = new Map<string, PendingEvent>();
  private recordsWithoutHost = 0;
  private readonly types = new Counter();
  private readonly hosts = new Counter();

  add(entry: LogEntry) {
    const { eventKey, auditId, host, recordType, resultBits } = entry.metadata;
    if (typeof eventKey !== 'string' || typeof auditId !== 'string' || typeof recordType !== 'string' || !entry.timestamp) return;
    this.records++;
    this.diagnostics.add(entry);
    this.types.add(recordType, entry.lineNumber);
    if (typeof host === 'string') this.hosts.add(host, entry.lineNumber);
    else this.recordsWithoutHost++;
    const bits = typeof resultBits === 'number' ? resultBits : 0;
    const existing = this.events.get(eventKey);
    if (existing) {
      existing.records++;
      existing.lastLine = entry.lineNumber;
      existing.bits |= bits;
      existing.outcome = outcomeFromBits(existing.bits);
    } else if (this.events.size < MAX_AUDIT_EVENT_GROUPS) {
      this.events.set(eventKey, { key: eventKey, auditId, host: typeof host === 'string' ? host : null,
        timestamp: entry.timestamp, records: 1, firstLine: entry.lineNumber, lastLine: entry.lineNumber,
        bits, outcome: outcomeFromBits(bits) });
    } else this.ungroupedRecords++;
  }

  result(): AuditSummary {
    const outcomes: AuditSummary['outcomes'] = { success: 0, failure: 0, mixed: 0, unknown: 0 };
    const recent: AuditEventGroup[] = [];
    for (const event of this.events.values()) {
      outcomes[event.outcome]++;
      const { key, auditId, host, timestamp, records, firstLine, lastLine, outcome } = event;
      recent.push({ key, auditId, host, timestamp, records, firstLine, lastLine, outcome });
      recent.sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.lastLine - a.lastLine);
      if (recent.length > 12) recent.pop();
    }
    return { diagnostics: this.diagnostics.result(), records: this.records, groupedEvents: this.events.size, ungroupedRecords: this.ungroupedRecords,
      outcomes, recordTypes: this.types.result(), hosts: this.hosts.result(), omittedTypes: this.types.omitted,
      omittedHosts: this.hosts.omitted, recordsWithoutHost: this.recordsWithoutHost, latestEvents: recent };
  }
}
