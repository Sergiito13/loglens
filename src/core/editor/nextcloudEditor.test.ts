import { describe, expect, it } from 'vitest';
import { nextcloudLine } from '../logs/parsers/fixtures/nextcloudFixture';
import { createNextcloudErrorPeakRange } from '../logs/processing/tableTimeRange';
import { nextcloudGroupKey } from './adapters/nextcloud.adapter';
import { getEditorAdapter } from './adapters/registry';
import { scanMatches } from './relatedIndex';

const adapter = getEditorAdapter('nextcloud');
const lines = [
  nextcloudLine({ reqId: 'DEMO-1' }),
  nextcloudLine({ reqId: 'DEMO-12', level: 4, app: 'files' }),
  nextcloudLine({ reqId: 'DEMO-1', level: 1, app: 'files' }),
  nextcloudLine({ reqId: 'DEMO-3', level: 2 }),
  nextcloudLine({ reqId: 'DEMO-4', time: 'Hora local' }),
];
const file = new Blob([lines.join('\r\n')]);

describe('Nextcloud editor', () => {
  it('correlates exact request IDs across apps and levels, never a prefix', async () => {
    const first = adapter.parser.parseLine(lines[0], 1)!;
    const action = adapter.inspect(first).actions[0];
    expect(action).toMatchObject({ label: 'Ver esta petición', filters: { reqId: 'DEMO-1' } });
    expect(await scanMatches(file, { text: '', problem: null, filters: action.filters! }, adapter, undefined, 31))
      .toEqual([1, 3]);
    expect(adapter.inspect(first).sections?.[0].text).toContain('Files.php:42');
  });
  it('matches exact exception group and scope, and peak excludes warning/unknown time', async () => {
    expect(await scanMatches(file, { problem: null, text: '', filters: {
      incident: nextcloudGroupKey('webdav', 'OCP\\Lock\\LockedException'),
    } }, adapter)).toEqual([1, 4, 5]);
    const at = Date.parse('2026-12-20T13:35:10Z');
    expect(await scanMatches(file, {
      problem: null, text: '', filters: {}, peakRange: createNextcloudErrorPeakRange(at, at),
    }, adapter)).toEqual([1, 2]);
  });
});
