import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { parseLinuxAuditdLine, LINUX_AUDITD_FORMAT } from './linuxAuditd.parser';

describe('native Linux Auditd', () => {
  it('preserves physical line, host, serial, UTC and no severity', () => {
    const raw = 'node=lab-a type=SYSCALL msg=audit(1700000000.123:42): success=no';
    const entry = parseLinuxAuditdLine(raw, 8)!;
    expect(entry).toMatchObject({ raw, lineNumber: 8, timestamp: '2023-11-14T22:13:20.123Z', level: 'Sin nivel',
      metadata: { recordType: 'SYSCALL', host: 'lab-a', auditId: '1700000000.123:42', eventKey: '["lab-a","1700000000.123:42"]', outcome: 'failure' } });
  });
  it('recognizes explicit outcomes only; respects quoted values and missing fields', () => {
    const line = (type: string, payload: string) => parseLinuxAuditdLine(`type=${type} msg=audit(1700000000.123:42): ${payload}`, 1)!.metadata.outcome;
    expect(line('USER_LOGIN', "msg='op=login res=success'")).toBe('success');
    expect(line('SYSCALL', 'note="success=no"')).toBe('unknown');
    expect(line('SYSCALL', 'success=no res=success')).toBe('mixed');
    expect(line('PATH', 'name="synthetic.txt"')).toBe('unknown');
    expect(line('SYSCALL', 'success=yes\x1dRES=failed')).toBe('success');
    expect(line('SYSCALL', 'success=yes junk')).toBe('success');
  });
  it('preserves separate keys for different hosts, dates and serial identifiers', () => {
    const records = [
      'node=lab-a type=PATH msg=audit(1700000000.123:42): item=0',
      'node=lab-b type=PATH msg=audit(1700000000.123:42): item=0',
      'type=PATH msg=audit(1700000000.123:42): item=0',
      'node=lab-a type=PATH msg=audit(1700000001.123:42): item=0',
      'node=lab-a type=PATH msg=audit(1700000000.123:43): item=0',
    ];
    expect(new Set(records.map(raw => parseLinuxAuditdLine(raw, 1)?.metadata.eventKey)).size).toBe(5);
    expect(detectLogFormat(records.join('\n')).format).toBe(LINUX_AUDITD_FORMAT);
  });
  it('rejects malformed or wrapped records and mixed recognized formats', () => {
    for (const line of ['type=SYSCALL msg=audit(999999999999.000:1): success=yes',
      'type=SYSCALL msg=audit(1700000000.12:2): success=yes', 'type=SYSCALL msg=audit(1700000000.123:x): success=yes',
      'kernel: type=SYSCALL msg=audit(1700000000.123:1): success=yes',
      'unrelated log']) expect(parseLinuxAuditdLine(line, 1)).toBeNull();
    expect(detectLogFormat('type=EOE msg=audit(1700000000.123:1):\n127.0.0.1 - - [10/Oct/2000:13:55:36 -0700] "GET / HTTP/1.1" 200 1').format).toBe('unknown');
  });
});
