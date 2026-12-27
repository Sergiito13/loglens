import { describe, expect, it } from 'vitest';
import { parseElasticsearchServerLine } from './elasticsearchServer.parser';
import { elasticsearchLine } from './fixtures/elasticsearchServerFixture';
import { detectLogFormat } from '../detection/detectLogFormat';

describe('Elasticsearch native Server JSON', () => {
  it('preserves explicit level, native metadata, raw line and UTC timestamp', () => {
    const raw = '  ' + elasticsearchLine({ 'log.level': 'WARN', 'error.type': 'java.lang.IllegalStateException',
      'error.message': 'demo', 'error.stack_trace': ['frame1', 'frame2'] });
    expect(parseElasticsearchServerLine(raw, 8)).toMatchObject({
      lineNumber: 8, level: 'WARN', timestamp: '2026-01-02T02:04:05.001Z', raw,
      metadata: { cluster: 'demo-cluster', node: 'node-demo', logger: 'org.elasticsearch.node.Node',
        exceptionType: 'java.lang.IllegalStateException', exceptionMessage: 'demo', stackTrace: 'frame1\nframe2' },
    });
  });
  it('does not infer severity or require optional cluster UUID or node ID', () => {
    expect(parseElasticsearchServerLine(elasticsearchLine({ message: 'ERROR detected in message only' }), 1)?.level).toBe('INFO');
    expect(parseElasticsearchServerLine(elasticsearchLine({ 'log.level': 'CRITICAL' }), 1)).toBeNull();
    expect(parseElasticsearchServerLine(elasticsearchLine({ '@timestamp': '2026-02-30T00:00:00Z' }), 1)).toBeNull();
    expect(parseElasticsearchServerLine(elasticsearchLine({ '@timestamp': '2026-01-02T00:00:00' }), 1)).toBeNull();
  });
  it('rejects generic ECS, slow/deprecation and malformed or non-object input', () => {
    for (const raw of [elasticsearchLine({ 'event.dataset': 'elasticsearch.index_search_slowlog' }),
      elasticsearchLine({ 'event.dataset': 'elasticsearch.deprecation' }), elasticsearchLine({ 'event.dataset': undefined }),
      elasticsearchLine({ 'log.logger': undefined }), '{}', '[]', '{', null]) {
      expect(parseElasticsearchServerLine(String(raw), 1)).toBeNull();
    }
    expect(detectLogFormat(elasticsearchLine()).format).toBe('elasticsearch-server-json');
  });
});
