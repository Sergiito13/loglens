import { POSTGRESQL_JSON_FORMAT, POSTGRESQL_JSON_NAME, parsePostgresqlJsonLine } from '../../parsers/postgresqlJson.parser';
import type { LogDetector } from '../types';

export const postgresqlJsonDetector: LogDetector = {
  id: POSTGRESQL_JSON_FORMAT,
  name: POSTGRESQL_JSON_NAME,
  matches: (line) => parsePostgresqlJsonLine(line, 1) !== null,
};
