import { describe, expect, it } from 'vitest';
import { getEditorAdapter } from '../../../../core/editor/adapters/registry';
import { inspectLogLine } from '../../../../core/editor/inspectLine';
import { buildLineIndex, readSelectedLines } from '../../../../core/editor/lineIndex';
import { scanMatches } from '../../../../core/editor/relatedIndex';
import { detectFileFormat } from '../../../../core/logs/detection/detectLogFormat';
import { processLogFile } from '../../../../core/logs/processing/processLogFile';
import { cloudflareDashboardModel } from './cloudflareDashboardModel';

describe('Cloudflare Logpush import workflow', () => {
  it('finds the original request behind a dashboard count past the preview', async () => {
    const row = (fields: Record<string, unknown> = {}) => JSON.stringify({
      RayID: 'aabbccddeeff1234',
      EdgeStartTimestamp: '2026-12-13T10:00:00.123456789Z',
      ClientRequestHost: 'shop.example',
      ClientRequestMethod: 'GET',
      ClientRequestURI: '/invoices',
      EdgeResponseStatus: 200,
      OriginResponseStatus: 200,
      CacheCacheStatus: 'miss',
      ...fields,
    });
    const targetUri = '/checkout?demo=1';
    const target = '  ' + row({
      RayID: 'aabbccddeeff1235',
      ClientRequestURI: targetUri,
      EdgeResponseStatus: 524,
      OriginResponseStatus: 0,
    });
    const prefix = 12_000;
    const file = new File([
      '\uFEFF', (row() + '\r\n').repeat(prefix), 'invalid\r\n', target,
    ], 'cloudflare.log', { type: 'text/plain' });

    expect(await detectFileFormat(file)).toMatchObject({ format: 'cloudflare-http' });
    const result = await processLogFile(file, { maxStoredEntries: 1 });
    expect(result.parsedLines).toBe(prefix + 1);
    expect(result.invalidLines).toBe(1);
    expect(result.entries).toHaveLength(1);
    expect(result.truncatedEntries).toBe(true);
    if (!result.cloudflareHttp) throw new Error('Missing Cloudflare summary');
    const dashboard = cloudflareDashboardModel(result.cloudflareHttp);
    const bucket = dashboard.edgeErrors.find(({ id }) => id === 'origin-zero');
    expect(bucket?.requests).toBe(1);
    if (!bucket?.filters) throw new Error('Missing Cloudflare drill-down filters');

    const adapter = getEditorAdapter('cloudflare-http');
    const numbers = await scanMatches(file, { problem: null, text: '', filters: bucket.filters }, adapter);
    expect(numbers).toEqual([prefix + 2]);
    const index = await buildLineIndex(file);
    const [line] = await readSelectedLines(file, index, numbers);
    expect(line).toMatchObject({ number: prefix + 2, text: target });
    if (!line) throw new Error('Missing original Cloudflare line');
    const inspected = inspectLogLine({ ...line, related: true }, adapter);
    expect(inspected?.message).toBe(target);
    expect(inspected?.fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'target', value: targetUri }),
      expect.objectContaining({ id: 'originStatus', value: '0 (sin respuesta HTTP)' }),
    ]));
  });
});
