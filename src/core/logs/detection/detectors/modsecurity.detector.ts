import { MODSECURITY_FORMAT, MODSECURITY_NAME, parseModsecurityLine } from '../../parsers/modsecurity.parser';
import type { LogDetector } from '../types';
export const modsecurityDetector:LogDetector={id:MODSECURITY_FORMAT,name:MODSECURITY_NAME,matches:line=>parseModsecurityLine(line,1)!==null};
