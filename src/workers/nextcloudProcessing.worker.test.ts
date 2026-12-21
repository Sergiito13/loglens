import { describe, expect, it } from 'vitest';
import { nextcloudLine } from '../core/logs/parsers/fixtures/nextcloudFixture';
import { processLogFile } from '../core/logs/processing/processLogFile';
import { detectLogFormat } from '../core/logs/detection/detectLogFormat';

describe('Nextcloud file processing', () => {
  it('recognizes Nextcloud by content and rejects a different log envelope mixed in the sample', () => {
    expect(detectLogFormat(nextcloudLine()).format).toBe('nextcloud');
    expect(detectLogFormat(nextcloudLine({ app: 'admin_audit' })).format).toBe('unknown');
    const other = '{"EventId":0,"LogLevel":"Error","Category":"Demo.Api","Message":"Synthetic"}';
    expect(detectLogFormat(other).format).toBe('aspnet-core-json');
    expect(detectLogFormat([nextcloudLine(), nextcloudLine(), other].join('\n')).format).toBe('unknown');
  });

  it('counts the entire file even when the preview retains only one physical line', async () => {
    const rows = [
      nextcloudLine(), nextcloudLine({ reqId: 'DEMO-2', level: 2, app: 'files', time: 'Hora local' }),
      nextcloudLine({ reqId: 'DEMO-3', level: 4, app: 'webdav' }), nextcloudLine({ level: 1, app: 'photos' }),
      nextcloudLine({ app: 'admin_audit' }), 'bad line',
    ];
    const lines: number[] = [];
    const result = await processLogFile(new File(['\uFEFF' + rows.join('\r\n')], 'nextcloud.ndjson'),
      { maxStoredEntries: 1, chunkSizeBytes: 39 }, line => lines.push(line));
    expect(result).toMatchObject({
      format: 'nextcloud', parsedLines: 4, invalidLines: 2, truncatedEntries: true,
      nextcloud: { events: 4, warnings: 1, errors: 2, affectedApps: 2, undated: 1 },
      temporal: { totalDated: 3 },
    });
    expect(result.entries).toHaveLength(1);
    expect(lines).toEqual([1, 2, 3, 4]);
    expect(result.nextcloud?.groups[0]).toMatchObject({ app: 'webdav', count: 2, firstLine: 1 });
  });
});
