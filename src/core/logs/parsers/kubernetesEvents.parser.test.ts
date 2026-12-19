import { describe, expect, it } from 'vitest';
import { kubernetesEventsParser } from './kubernetesEvents.parser';

const core = {
  involvedObject: { kind: 'Pod', name: 'web', namespace: 'demo' },
  type: 'Warning', reason: 'FailedScheduling', message: 'No nodes disponibles',
  lastTimestamp: '2026-12-19T02:03:04+02:00', count: 4,
};
const modern = {
  regarding: { kind: 'Pod', name: 'api', namespace: 'prod' },
  type: 'Normal', reason: 'Pulled', note: 'Image pulled',
  eventTime: '0001-01-01T00:00:00Z', series: { count: 8, lastObservedTime: '2026-12-19T01:00:00.123456Z' },
};
describe('Kubernetes Events parser', () => {
  it('normalizes both official schemas and retains original lines in BOM/CRLF exports', () => {
    const raw = '\uFEFF' + JSON.stringify({ apiVersion: 'events.k8s.io/v1', kind: 'EventList', items: [core, false, modern] }, null, 2).replaceAll('\n', '\r\n');
    const result = kubernetesEventsParser.parseText!(raw);
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0]).toMatchObject({ lineNumber: 5, timestamp: '2026-12-19T00:03:04.000Z',
      metadata: { namespace: 'demo', occurrences: 4, resourceName: 'web' } });
    expect(result.entries[1]).toMatchObject({ timestamp: '2026-12-19T01:00:00.123Z', metadata: { occurrences: 8 } });
    expect(result.issues).toHaveLength(1);
    expect(result.totalNonEmptyLines).toBe(raw.split('\r\n').length);
    expect(JSON.parse(result.entries[1].raw)).toEqual(modern);
  });

  it('rejects broken documents but accepts an empty typed list', () => {
    expect(() => kubernetesEventsParser.parseText!('{"items":[')).toThrow('JSON completo');
    expect(kubernetesEventsParser.parseText!('{"apiVersion":"v1","kind":"EventList","items":[]}').entries).toEqual([]);
  });

  it('defaults to one occurrence and does not invent a timestamp for zero or zoneless dates', () => {
    const entry = kubernetesEventsParser.parseLine(JSON.stringify({ ...modern, series: { count: -1 }, lastTimestamp: '2026-12-19T01:00:00' }), 3);
    expect(entry).toMatchObject({ timestamp: null, metadata: { occurrences: 1 } });
  });
});
