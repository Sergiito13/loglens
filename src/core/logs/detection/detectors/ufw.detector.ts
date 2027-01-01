import { UFW_FORMAT, UFW_NAME, parseUfwLine } from '../../parsers/ufw.parser';
import type { LogDetector } from '../types';
export const ufwDetector:LogDetector={id:UFW_FORMAT,name:UFW_NAME,matches:line=>parseUfwLine(line,1)!==null};
