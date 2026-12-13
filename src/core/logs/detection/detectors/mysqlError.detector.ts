import { MYSQL_ERROR_FORMAT, MYSQL_ERROR_NAME, parseMysqlErrorLine } from '../../parsers/mysqlError.parser';
import type { LogDetector } from '../types';

export const mysqlErrorDetector: LogDetector = {
  id: MYSQL_ERROR_FORMAT,
  name: MYSQL_ERROR_NAME,
  matches: (line) => parseMysqlErrorLine(line, 1) !== null,
};
