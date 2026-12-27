import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { KubernetesEventRow } from '../../../../core/logs/analysis/kubernetesEventsSummary';
import { KubernetesEventTable } from './KubernetesEventTable';
import { filterKubernetesRows } from './kubernetesEventFilters';

const events: KubernetesEventRow[] = [
  { line: 9, type: 'Warning', namespace: 'demo', reason: 'FailedScheduling', resource: 'Pod/web', message: '<script>only text</script>', occurrences: 5, timestamp: null },
  { line: 40, type: 'Normal', namespace: 'demo-other', reason: 'Pulled', resource: 'Pod/app', message: 'Image pulled', occurrences: 1, timestamp: null },
];
describe('Kubernetes event table', () => {
  it('combines exact namespace, type and case-insensitive search', () => {
    expect(filterKubernetesRows(events, 'Warning', 'DEMO', 'scheduling')).toEqual([events[0]]);
    expect(filterKubernetesRows(events, '', 'demo', '')).toEqual([events[0]]);
    expect(filterKubernetesRows(events, 'Normal', '', 'IMAGE')).toEqual([events[1]]);
  });
  it('renders original line anchors and escapes strings from the export', () => {
    const html = renderToStaticMarkup(<KubernetesEventTable rows={events} onOpen={vi.fn()} />);
    expect(html).toContain('Línea 9');
    expect(html).toContain('Línea 40');
    expect(html).toContain('&lt;script&gt;only text&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });
});

it('separates event objects from occurrences and filters exact original JSON lines', async () => {
  const { getEditorAdapter } = await import('../../../../core/editor/adapters/registry');
  const { scanMatches } = await import('../../../../core/editor/relatedIndex');
  const { processLogFile } = await import('../../../../core/logs/processing/processLogFile');
  const event = (namespace: string, type: string, count: number, reason: string, name = 'web') => ({
    type, count, reason, message: 'synthetic', involvedObject: { namespace, kind: 'Pod', name },
  });
  const doc = { apiVersion: 'v1', kind: 'EventList', items: [
    event('alpha', 'Warning', 8, 'BackOff'), event('beta', 'Warning', 2, 'BackOff'),
    event('alpha', 'Normal', 1, 'Started'), event('alpha', 'Warning', 1, 'Unhealthy', 'api'),
    event('', 'Warning', 3, 'Unhealthy'), {},
  ] };
  const file = new File([JSON.stringify(doc, null, 2)], 'events.json');
  const result = await processLogFile(file);
  const summary = result.kubernetesEvents!;
  expect(summary).toMatchObject({ events: 5, warnings: 4, normal: 1, repeatedWarnings: 3, warningOccurrences: 14, affectedResources: 4, occurrences: 15, invalidItems: 1 });
  expect(summary.reasons.map(row => [row.name, row.events, row.occurrences])).toEqual([['BackOff', 2, 10], ['Unhealthy', 2, 4]]);
  const adapter = getEditorAdapter('kubernetes-events');
  const spans = adapter.parser.parseText!(await file.text()).entries;
  const lines = (indices: number[]) => indices.flatMap(i => Array.from({ length: Number(spans[i].metadata.endLineNumber) - spans[i].lineNumber + 1 }, (_, n) => spans[i].lineNumber + n));
  const match = (filters: Record<string, string>, input: Blob = file) => scanMatches(input, { problem: null, text: '', filters }, adapter);
  expect(await match({ kubeEventLine: String(summary.rows[0].line) })).toEqual(lines([0]));
  expect(await match({ kubeType: 'Warning', kubeResource: JSON.stringify(['alpha','Pod','web']) })).toEqual(lines([0]));
  expect(await match({ kubeType: 'Warning', kubeReason: 'BackOff' })).toEqual(lines([0,1]));
  expect(await match({ kubeType: 'Warning', kubeNamespace: JSON.stringify('') })).toEqual(lines([4]));
  expect(await match({ kubeType: 'Warning', kubeRepeat: 'repeated' })).toEqual(lines([0,1,4]));
  expect(await match({ kubeType: 'Warning', kubeReason: 'BackOff' }, new Blob([JSON.stringify(doc)]))).toEqual([1]);
  await expect(match({ kubeResource: 'not JSON' })).rejects.toThrow('kubeResource');
});

it('does not invent warnings for empty or Normal-only files', async () => {
  const { processLogFile } = await import('../../../../core/logs/processing/processLogFile');
  const doc = { apiVersion: 'v1', kind: 'EventList', items: [] as unknown[] };
  const empty = await processLogFile(new File([JSON.stringify(doc)], 'events.json'));
  expect(empty.kubernetesEvents).toMatchObject({ events: 0, warnings: 0, normal: 0, warningOccurrences: 0, affectedResources: 0, reasons: [] });
  doc.items.push({ type: 'Normal', count: 4, reason: 'Pulled', message: 'Image present', regarding: { namespace: 'test', kind: 'Pod', name: 'api' } });
  const normal = await processLogFile(new File([JSON.stringify(doc)], 'events.json'));
  expect(normal.kubernetesEvents).toMatchObject({ events: 1, normal: 1, warnings: 0, repeatedWarnings: 0, warningOccurrences: 0, occurrences: 4, resources: [] });
});