import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../detection/detectLogFormat';
import { processLogFile } from '../processing/processLogFile';
import { parseSystemdJournalJsonLine, SYSTEMD_JOURNAL_FORMAT } from './systemdJournalJson.parser';

const envelope = {
  __CURSOR: 's=23857baf92d74d198b345c17dc419a15;i=887;b=29ff28dbaa864c38afa6bf7d4f4ceef7;m=15690;t=6474846384320;x=7ab0bbf274d4f2aa',
  __REALTIME_TIMESTAMP: '1797336000123456',
  __MONOTONIC_TIMESTAMP: '87735',
  _BOOT_ID: '29ff28dbaa864c38afa6bf7d4f4ceef7',
  PRIORITY: '4',
  MESSAGE: 'Network link is not ready',
  _SYSTEMD_UNIT: 'systemd-networkd.service',
  SYSLOG_IDENTIFIER: 'systemd-networkd',
  _HOSTNAME: 'lab-node',
  _PID: '812',
  _TRANSPORT: 'stdout',
};

const row = (extra: Record<string, unknown> = {}) => JSON.stringify({ ...envelope, ...extra });
const parse = (extra: Record<string, unknown> = {}) => parseSystemdJournalJsonLine(row(extra), 7);

describe('systemd native Journal JSON', () => {
  it('preserves the original line and microseconds while exposing an ISO UTC timestamp', () => {
    const raw = '  ' + row() + ' ';
    expect(parseSystemdJournalJsonLine(raw, 7)).toEqual({
      format: SYSTEMD_JOURNAL_FORMAT,
      lineNumber: 7,
      raw,
      timestamp: '2026-12-15T12:00:00.123Z',
      level: 'warn',
      message: envelope.MESSAGE,
      metadata: {
        sourceTimestamp: envelope.__REALTIME_TIMESTAMP, bootId: envelope._BOOT_ID, priority: 4,
        service: envelope._SYSTEMD_UNIT, unit: envelope._SYSTEMD_UNIT, identifier: envelope.SYSLOG_IDENTIFIER,
        hostname: envelope._HOSTNAME, cursor: envelope.__CURSOR, pid: envelope._PID, transport: envelope._TRANSPORT,
      },
    });
  });

  it.each([
    ['0', 'emerg'], ['1', 'alert'], ['2', 'crit'], ['3', 'error'],
    ['4', 'warn'], ['5', 'notice'], ['6', 'info'], ['7', 'debug'],
    [undefined, 'unknown'], [null, 'unknown'], ['8', 'unknown'],
    [[3, 5], 'unknown'], ['03', 'unknown'],
  ])('maps priority %j to %s without guessing', (PRIORITY, level) => {
    expect(parse({ PRIORITY })?.level).toBe(level);
  });

  it.each([
    [{ _SYSTEMD_UNIT: undefined, _SYSTEMD_USER_UNIT: 'backup.service' }, 'backup.service'],
    [{ _SYSTEMD_UNIT: undefined }, 'systemd-networkd'],
    [{ _SYSTEMD_UNIT: undefined, SYSLOG_IDENTIFIER: undefined, _TRANSPORT: 'kernel' }, 'kernel'],
    [{ _SYSTEMD_UNIT: undefined, SYSLOG_IDENTIFIER: undefined }, undefined],
  ])('derives service from journal metadata', (extra, service) => {
    expect(parse(extra)?.metadata.service).toBe(service);
  });

  it.each([
    ['first\nsecond', 'first\nsecond'],
    [['first', [195, 40], 'second'], 'first\nsecond'],
    [[195, 40], ''],
    [null, ''],
    [undefined, ''],
  ])('retains the entry when its message is repeated, binary or omitted: %j', (MESSAGE, message) => {
    expect(parse({ MESSAGE })).toMatchObject({ message });
  });

  it.each([
    { __REALTIME_TIMESTAMP: '2026-12-15T12:00:00Z' },
    { __REALTIME_TIMESTAMP: '-1' },
    { __REALTIME_TIMESTAMP: '18446744073709551615' },
    { _BOOT_ID: 'not-a-boot-id' },
    { __CURSOR: undefined, __MONOTONIC_TIMESTAMP: undefined },
  ])('rejects invalid journald addressing: %j', (extra) => {
    expect(parse(extra)).toBeNull();
    expect(detectLogFormat(row(extra)).format).toBe('unknown');
  });

  it.each([
    '{"MESSAGE":"generic","PRIORITY":"4"}',
    '{"__REALTIME_TIMESTAMP":"123456789","_BOOT_ID":"29ff28dbaa864c38afa6bf7d4f4ceef7"}',
    '{"LogLevel":"Warning","Category":"App","EventId":1,"Message":"message"}',
    '[{"MESSAGE":"array rather than JSON Lines"}]',
    '{"MESSAGE":',
    '__REALTIME_TIMESTAMP=1797336000123456',
  ])('does not mistake another format for Journal JSON: %s', (raw) => {
    expect(parseSystemdJournalJsonLine(raw, 1)).toBeNull();
    expect(detectLogFormat(raw).format).not.toBe(SYSTEMD_JOURNAL_FORMAT);
  });

  it('detects native JSON Lines with a BOM, Windows line endings and an invalid row', () => {
    expect(detectLogFormat('\uFEFF' + [row(), '{broken}', row({ PRIORITY: '3' })].join('\r\n')))
      .toMatchObject({ format: SYSTEMD_JOURNAL_FORMAT, matchedLines: 2, sampledLines: 3 });
  });

  it('does not classify a mixed ASP.NET and journal export', () => {
    const aspnet = '{"LogLevel":"Warning","Category":"App","EventId":1,"Message":"message"}';
    expect(detectLogFormat([row(), row(), aspnet].join('\n')).format).toBe('unknown');
  });

  it.each(['journal.jsonl', 'journal.ndjson', 'journal.log'])('imports %s through the existing pipeline', async (name) => {
    const file = new File([[row(), '{broken}', row({ PRIORITY: '3' })].join('\n')], name);
    const result = await processLogFile(file);
    expect(result).toMatchObject({ format: SYSTEMD_JOURNAL_FORMAT, parsedLines: 2, invalidLines: 1, levelCounts: { warn: 1, error: 1 } });
    expect(result.entries.map((entry) => entry.lineNumber)).toEqual([1, 3]);
    expect(result.issues[0]?.lineNumber).toBe(2);
  });
});
