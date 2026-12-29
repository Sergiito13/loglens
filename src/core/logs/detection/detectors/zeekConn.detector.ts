import { countZeekConnMatches, parseZeekConnJson, ZEEK_CONN_FORMAT, ZEEK_CONN_NAME } from '../../parsers/zeekConn.parser';
import type { LogDetector } from '../types';
export const zeekConnDetector:LogDetector = {
  id:ZEEK_CONN_FORMAT,name:ZEEK_CONN_NAME,matches:line=>parseZeekConnJson(line,1)!==null,countSampleMatches:countZeekConnMatches,
};
