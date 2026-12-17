import type { LogDetector } from '../types';
import { APACHE_ERROR_FORMAT, parseApacheErrorLine } from '../../parsers/apacheError.parser';

export const apacheErrorDetector: LogDetector = {
  id: APACHE_ERROR_FORMAT,
  name: 'Apache HTTP Server Error Log',
  matches: (line) => parseApacheErrorLine(line, 1) !== null,
};
