import {
  countSpringBootSampleMatches, parseSpringBootLine, SPRING_BOOT_FORMAT, SPRING_BOOT_NAME,
} from '../../parsers/springBoot.parser';
import type { LogDetector } from '../types';

export const springBootDetector: LogDetector = {
  id: SPRING_BOOT_FORMAT,
  name: SPRING_BOOT_NAME,
  matches: (line) => parseSpringBootLine(line, 1) !== null,
  countSampleMatches: countSpringBootSampleMatches,
};
