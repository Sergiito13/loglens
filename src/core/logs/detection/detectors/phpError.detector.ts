import { countPhpErrorSampleMatches, parsePhpErrorLine, PHP_ERROR_FORMAT, PHP_ERROR_NAME } from '../../parsers/phpError.parser';
import type { LogDetector } from '../types';

export const phpErrorDetector: LogDetector = {
  id: PHP_ERROR_FORMAT, name: PHP_ERROR_NAME,
  matches: line => Boolean(parsePhpErrorLine(line, 1)),
  countSampleMatches: countPhpErrorSampleMatches,
};

