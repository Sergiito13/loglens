import { SQUID_FORMAT, SQUID_NAME, parseSquidLine } from '../../parsers/squid.parser';
import type { LogDetector } from '../types';
export const squidDetector: LogDetector = { id:SQUID_FORMAT, name:SQUID_NAME, matches:line=>parseSquidLine(line,1)!==null };
