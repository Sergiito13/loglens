import { createCloudTrailDiagnostics, type CloudTrailDiagnostics } from './cloudTrailDiagnostics';
import type { LogEntry } from '../parsers/types';

type Group = { name: string; events: number; explicitErrors: number };
export interface CloudTrailRow {
  record: number;
  line: number;
  endLine: number;
  timestamp: string;
  service: string;
  action: string;
  identityType: string;
  region: string;
  errorCode: string;
}
export interface CloudTrailSummary {
  diagnostics: CloudTrailDiagnostics;
  events: number;
  explicitErrors: number;
  withoutErrorCode: number;
  invalidItems: number;
  rows: CloudTrailRow[];
  services: Group[];
  actions: Group[];
  identityTypes: Group[];
  omitted: { services: number; actions: number; identityTypes: number };
}

const MAX_GROUPS = 500;
function group(groups: Map<string, Group>, name: string, error: boolean): boolean {
  const saved = groups.get(name);
  if (saved) {
    saved.events++;
    saved.explicitErrors += Number(error);
  } else {
    if (groups.size >= MAX_GROUPS) return false;
    groups.set(name, { name, events: 1, explicitErrors: Number(error) });
  }
  return true;
}
function ranked(groups: Map<string, Group>): Group[] {
  return [...groups.values()].sort((a, b) => b.events - a.events || a.name.localeCompare(b.name)).slice(0, 10);
}

/** All bounded document records are retained as projected rows; raw events are never retained here. */
export function createCloudTrailSummary() {
  const rows: CloudTrailRow[] = [];
  const diagnostics = createCloudTrailDiagnostics();
  const services = new Map<string, Group>();
  const actions = new Map<string, Group>();
  const identityTypes = new Map<string, Group>();
  const omitted = { services: 0, actions: 0, identityTypes: 0 };
  let explicitErrors = 0;
  return {
    add(entry: LogEntry) {
      const row = {
        record: Number(entry.metadata.recordNumber), line: entry.lineNumber,
        endLine: Number(entry.metadata.endLineNumber), timestamp: entry.timestamp!,
        service: String(entry.metadata.eventSource), action: String(entry.metadata.action),
        identityType: String(entry.metadata.identityType), region: String(entry.metadata.region),
        errorCode: String(entry.metadata.errorCode),
      };
      rows.push(row);
      diagnostics.add(entry);
      const error = row.errorCode.length > 0;
      explicitErrors += Number(error);
      if (!group(services, row.service, error)) omitted.services++;
      if (!group(actions, row.service + ' / ' + row.action, error)) omitted.actions++;
      if (!group(identityTypes, row.identityType, error)) omitted.identityTypes++;
    },
    finish(invalidItems: number): CloudTrailSummary {
      return {
        diagnostics: diagnostics.finish(), events: rows.length, explicitErrors, withoutErrorCode: rows.length - explicitErrors, invalidItems,
        rows, services: ranked(services), actions: ranked(actions), identityTypes: ranked(identityTypes), omitted,
      };
    },
  };
}

