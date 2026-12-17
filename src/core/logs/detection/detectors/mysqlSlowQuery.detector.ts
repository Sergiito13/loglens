import {
  countMysqlSlowQuerySampleMatches,
  MYSQL_SLOW_QUERY_FORMAT,
  MYSQL_SLOW_QUERY_NAME,
} from '../../parsers/mysqlSlowQuery.parser';
import type { LogDetector } from '../types';

export const mysqlSlowQueryDetector: LogDetector = {
  id: MYSQL_SLOW_QUERY_FORMAT,
  name: MYSQL_SLOW_QUERY_NAME,
  // A marker on its own also occurs in SQL comments; require the full envelope.
  matches: () => false,
  countSampleMatches: countMysqlSlowQuerySampleMatches,
};
