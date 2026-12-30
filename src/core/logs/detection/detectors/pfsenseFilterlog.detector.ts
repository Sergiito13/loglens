import { parsePfsenseFilterlogLine, PFSENSE_FILTERLOG_FORMAT, PFSENSE_FILTERLOG_NAME } from '../../parsers/pfsenseFilterlog.parser';
import type { LogDetector } from '../types';

export const pfsenseFilterlogDetector:LogDetector={
  id:PFSENSE_FILTERLOG_FORMAT,name:PFSENSE_FILTERLOG_NAME,matches:line=>parsePfsenseFilterlogLine(line,1)!==null,
};
