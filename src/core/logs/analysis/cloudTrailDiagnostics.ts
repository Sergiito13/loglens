import type { LogEntry } from '../parsers/types';

// Literal codes, not a heuristic over free text. Other service-specific codes remain ordinary errors.
const deniedCodes = new Set(['AccessDenied', 'AccessDeniedException', 'UnauthorizedOperation', 'Client.UnauthorizedOperation', 'AuthorizationError', 'AuthorizationErrorException', 'VpceAccessDenied']);
export function cloudTrailOutcome(entry: LogEntry): 'denied' | 'other-error' | 'without-error' {
  const code = String(entry.metadata.errorCode ?? '');
  return !code ? 'without-error' : deniedCodes.has(code) ? 'denied' : 'other-error';
}
export const explicitFlag = (value: unknown) => value === true ? 'true' : value === false ? 'false' : 'unknown';
const present = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
export function identityEvidence(identity: Record<string, unknown> | undefined): string {
  const arn = present(identity?.arn), principal = present(identity?.principalId);
  return arn && principal ? 'both' : arn ? 'arn' : principal ? 'principal' : 'neither';
}
export interface CloudTrailGroup { name: string; events: number; explicitErrors: number; firstLine?: number }
function ranking() {
  const groups = new Map<string, CloudTrailGroup>();
  let omitted = 0;
  return {
    add(name: string, entry: LogEntry) {
      if (!name) return;
      const previous = groups.get(name);
      const error = Number(cloudTrailOutcome(entry) !== 'without-error');
      if (previous) { previous.events++; previous.explicitErrors += error; }
      else if (groups.size < 500) groups.set(name, { name, events: 1, explicitErrors: error, firstLine: entry.lineNumber });
      else omitted++;
    },
    finish() { return { rows: [...groups.values()].sort((a,b) => b.events-a.events || a.name.localeCompare(b.name)).slice(0,8), omitted }; },
  };
}
export function createCloudTrailDiagnostics() {
  const groups = { regions: ranking(), codes: ranking(), eventTypes: ranking(), categories: ranking() };
  const outcomes = { denied: 0, 'other-error': 0, 'without-error': 0 };
  const readOnly = { true: 0, false: 0, unknown: 0 };
  const management = { true: 0, false: 0, unknown: 0 };
  const identity = { both: 0, arn: 0, principal: 0, neither: 0 };
  const ids = new Map<string,number>();
  let duplicateRecords = 0, repeatedIds = 0;
  return {
    add(entry: LogEntry) {
      groups.regions.add(String(entry.metadata.region), entry);
      groups.codes.add(String(entry.metadata.errorCode), entry);
      groups.eventTypes.add(String(entry.metadata.eventType ?? ''), entry);
      groups.categories.add(String(entry.metadata.eventCategory ?? ''), entry);
      outcomes[cloudTrailOutcome(entry)]++;
      readOnly[explicitFlag(entry.metadata.readOnly)]++;
      management[explicitFlag(entry.metadata.managementEvent)]++;
      identity[entry.metadata.identityEvidence as keyof typeof identity ?? 'neither']++;
      const id = String(entry.metadata.eventID);
      const previous = ids.get(id) ?? 0;
      if (previous === 1) { repeatedIds++; duplicateRecords += 2; }
      else if (previous > 1) duplicateRecords++;
      ids.set(id, previous + 1);
    },
    finish() {
      return { regions:groups.regions.finish(), codes:groups.codes.finish(), eventTypes:groups.eventTypes.finish(), categories:groups.categories.finish(),
        outcomes,readOnly,management,identity, uniqueIds:ids.size,repeatedIds,duplicateRecords };
    },
  };
}
export type CloudTrailDiagnostics = ReturnType<ReturnType<typeof createCloudTrailDiagnostics>['finish']>;
