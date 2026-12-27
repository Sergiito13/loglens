import { expect, it } from 'vitest';
import { ElasticsearchAggregator } from './elasticsearchServerSummary';
import { parseElasticsearchServerLine } from '../parsers/elasticsearchServer.parser';
import { elasticsearchLine } from '../parsers/fixtures/elasticsearchServerFixture';

it('aggregates only explicit severity and observed exception types, with bounded groups', () => {
  const aggregate = new ElasticsearchAggregator();
  for (let i = 0; i < 503; i++) {
    aggregate.add(parseElasticsearchServerLine(elasticsearchLine({
      'log.level': i % 2 ? 'WARN' : 'ERROR', 'elasticsearch.node.name': 'node-' + i,
      'error.type': i === 1 ? 'SyntheticException' : undefined,
    }), i + 1)!);
  }
  const summary = aggregate.result();
  expect(summary).toMatchObject({ events: 503, errors: 252, warnings: 251, exceptionEvents: 1,
    omitted: { node: 3 }, missing: { exceptionType: 502 } });
  expect(summary.groups.exceptionType).toEqual([{ name: 'SyntheticException', count: 1, errors: 0, firstLine: 2 }]);
  expect(summary.groups.node).toHaveLength(12);
  expect(summary.latestErrors).toHaveLength(10);
  expect(summary.latestErrors[0].line).toBe(503);
});
