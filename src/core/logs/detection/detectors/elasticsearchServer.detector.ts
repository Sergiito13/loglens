import { ELASTICSEARCH_SERVER_FORMAT, ELASTICSEARCH_SERVER_NAME, parseElasticsearchServerLine } from '../../parsers/elasticsearchServer.parser';
import type { LogDetector } from '../types';

export const elasticsearchServerDetector: LogDetector = {
  id: ELASTICSEARCH_SERVER_FORMAT, name: ELASTICSEARCH_SERVER_NAME, matches: line => parseElasticsearchServerLine(line, 1) !== null,
};
