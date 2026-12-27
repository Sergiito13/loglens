import { expect, it } from 'vitest';
import { LinuxAuditdAggregator, MAX_AUDIT_EVENT_GROUPS } from './linuxAuditdSummary';
import { parseLinuxAuditdLine } from '../parsers/linuxAuditd.parser';

it('groups interleaved records by exact native key and combines explicit outcomes', () => {
  const aggregate = new LinuxAuditdAggregator();
  [
    'node=lab-a type=SYSCALL msg=audit(1700000000.123:1): success=no',
    'node=lab-b type=SYSCALL msg=audit(1700000000.123:1): success=yes',
    'node=lab-a type=PATH msg=audit(1700000000.123:1): item=0',
    'node=lab-a type=USER_LOGIN msg=audit(1700000000.123:1): msg=\'res=success\'',
    'type=PATH msg=audit(1700000000.123:1): item=0',
  ].forEach((raw, i) => aggregate.add(parseLinuxAuditdLine(raw, i + 1)!));
  expect(aggregate.result()).toMatchObject({ records: 5, groupedEvents: 3, recordsWithoutHost: 1,
    outcomes: { success: 1, failure: 0, mixed: 1, unknown: 1 },
    latestEvents: expect.arrayContaining([expect.objectContaining({ host: 'lab-a', records: 3, firstLine: 1, lastLine: 4, outcome: 'mixed' })]) });
});

it('does not silently estimate distinct events after crossing the cap', () => {
  const aggregate = new LinuxAuditdAggregator();
  for (let i = 0; i <= MAX_AUDIT_EVENT_GROUPS; i++) {
    aggregate.add(parseLinuxAuditdLine(`type=PATH msg=audit(1700000000.123:${i}): item=0`, i + 1)!);
  }
  aggregate.add(parseLinuxAuditdLine('type=EOE msg=audit(1700000000.123:0):', MAX_AUDIT_EVENT_GROUPS + 2)!);
  aggregate.add(parseLinuxAuditdLine(`type=EOE msg=audit(1700000000.123:${MAX_AUDIT_EVENT_GROUPS}):`, MAX_AUDIT_EVENT_GROUPS + 3)!);
  expect(aggregate.result()).toMatchObject({ records: MAX_AUDIT_EVENT_GROUPS + 3, groupedEvents: MAX_AUDIT_EVENT_GROUPS, ungroupedRecords: 2, outcomes: { unknown: MAX_AUDIT_EVENT_GROUPS } });
});
