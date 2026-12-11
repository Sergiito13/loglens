import {
  countLaravelSampleMatches, LARAVEL_FORMAT, LARAVEL_NAME, parseLaravelLine,
} from '../../parsers/laravel.parser';
import type { LogDetector } from '../types';

export const laravelDetector: LogDetector = {
  id: LARAVEL_FORMAT,
  name: LARAVEL_NAME,
  matches: (line) => parseLaravelLine(line, 1) !== null,
  countSampleMatches: countLaravelSampleMatches,
};
