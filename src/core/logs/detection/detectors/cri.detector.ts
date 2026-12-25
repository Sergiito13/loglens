import { CRI_FORMAT, CRI_NAME, parseCriLine } from '../../parsers/cri.parser';
import type { LogDetector } from '../types';
export const criDetector: LogDetector={id:CRI_FORMAT,name:CRI_NAME,matches:line=>parseCriLine(line,1)!==null};
