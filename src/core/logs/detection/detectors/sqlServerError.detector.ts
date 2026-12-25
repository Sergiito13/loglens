import { countSqlServerMatches, SQL_SERVER_FORMAT, SQL_SERVER_NAME } from '../../parsers/sqlServerError.parser';
import type { LogDetector } from '../types';

export const sqlServerErrorDetector: LogDetector = {
  id: SQL_SERVER_FORMAT, name: SQL_SERVER_NAME, matches: () => false, countSampleMatches: countSqlServerMatches,
};
