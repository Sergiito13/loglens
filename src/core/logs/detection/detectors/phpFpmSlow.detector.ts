import { countPhpFpmSlowSampleMatches, PHP_FPM_SLOW_FORMAT, PHP_FPM_SLOW_NAME } from '../../parsers/phpFpmSlowSyntax';
import type { LogDetector } from '../types';

// Registered when streaming import is wired; no partially supported import path.
export const phpFpmSlowDetector: LogDetector = {
  id: PHP_FPM_SLOW_FORMAT,
  name: PHP_FPM_SLOW_NAME,
  matches: () => false,
  countSampleMatches: countPhpFpmSlowSampleMatches,
};
