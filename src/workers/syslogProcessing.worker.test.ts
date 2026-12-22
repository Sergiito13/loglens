import { describe, expect, it } from 'vitest';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { acceptsLogFilename } from '../core/logs/processing/logFileExtensions';

const modern = '<131>1 2026-12-22T13:34:56Z demo service 42 EVT - mensaje';
const legacy = '<132>Dec 22 13:34:57 demo other[17]: warning';
const local = 'Dec 22 13:34:58 second daemon: demo';

describe('Syslog imports', () => {
  it('detects both dialects by content and rejects mixed unrelated formats', () => {
    expect(detectLogFormat([modern, legacy, local].join('\n')).format).toBe('syslog');
    expect(detectLogFormat('syslog')).toMatchObject({ format: 'unknown' });
    const nginx = '2026/12/22 13:34:56 [error] 1#1: demo';
    expect(detectLogFormat([modern, modern, nginx].join('\n')).format).toBe('unknown');
    expect(acceptsLogFilename('syslog')).toBe(true);
    expect(acceptsLogFilename('messages')).toBe(true);
    expect(acceptsLogFilename('syslog.gz')).toBe(false);
  });
  it('counts valid physical lines from tiny chunks and preserves unknown legacy metadata', async () => {
    const marks: number[] = [];
    const result = await processLogFile(new File(['\uFEFF' + [modern, legacy, local, 'broken', ''].join('\r\n')], 'syslog'),
      { chunkSizeBytes: 11, maxStoredEntries: 1 }, line => marks.push(line));
    expect(result).toMatchObject({ format: 'syslog', parsedLines: 3, invalidLines: 1,
      truncatedEntries: true, temporal: { totalDated: 1 },
      syslog: { events: 3, errors: 1, warnings: 1, undated: 2, unknownPriority: 1, hostCount: 2, modern: 1, legacy: 2 } });
    expect(result.syslog?.hosts[0]).toMatchObject({ name: 'demo', count: 2, errors: 1, firstLine: 1 });
    expect(result.entries).toHaveLength(1);
    expect(marks).toEqual([1, 2, 3]);
  });
});
