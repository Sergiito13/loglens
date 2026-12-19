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
