import { countIisW3cMatches, IIS_W3C_FORMAT, IIS_W3C_NAME } from '../../parsers/iisW3cSyntax';
import type { LogDetector } from '../types';

export const iisW3cDetector: LogDetector = {
  id: IIS_W3C_FORMAT, name: IIS_W3C_NAME, matches: () => false, countSampleMatches: countIisW3cMatches,
};
