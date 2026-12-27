import { expect, it } from 'vitest';
import { detectLogFormat } from './detectLogFormat';
import { elasticsearchLine } from '../parsers/fixtures/elasticsearchServerFixture';
import { rabbitmqFixture } from '../parsers/fixtures/rabbitmqJsonFixture';
import { logDetectors } from './detectors';

it('keeps native Elasticsearch and RabbitMQ separate in the shared detection registry', () => {
  const elastic = elasticsearchLine();
  const rabbit = rabbitmqFixture();
  const matching = (line: string) => logDetectors.filter(detector => detector.matches(line)).map(detector => detector.id);
  expect(matching(elastic)).toEqual(['elasticsearch-server-json']);
  expect(matching(rabbit)).toEqual(['rabbitmq-json']);
  expect(detectLogFormat(elastic + '\n' + rabbit).format).toBe('unknown');
  const ambiguous = JSON.stringify({ ...JSON.parse(elastic), ...JSON.parse(rabbit) });
  expect(detectLogFormat(ambiguous).format).toBe('unknown');
});
