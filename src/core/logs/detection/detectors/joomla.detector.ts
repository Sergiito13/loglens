import { countJoomlaMatches, JOOMLA_FORMAT, JOOMLA_NAME } from '../../parsers/joomlaSyntax';
import type { LogDetector } from '../types';

export const joomlaDetector: LogDetector = {
  id: JOOMLA_FORMAT, name: JOOMLA_NAME, matches: () => false, countSampleMatches: countJoomlaMatches,
};
