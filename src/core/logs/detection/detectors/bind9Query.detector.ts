import { BIND9_QUERY_FORMAT,BIND9_QUERY_NAME,parseBind9QueryLine } from '../../parsers/bind9Query.parser';
import type { LogDetector } from '../types';
export const bind9QueryDetector:LogDetector={id:BIND9_QUERY_FORMAT,name:BIND9_QUERY_NAME,matches:line=>parseBind9QueryLine(line,1)!==null};
