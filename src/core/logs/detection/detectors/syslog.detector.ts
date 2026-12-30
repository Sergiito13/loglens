import { isFortigateTrafficCandidate } from '../../parsers/fortigateTraffic.parser';
import { parseHaproxyHttpLine } from '../../parsers/haproxyHttp.parser';
import { isPfsensePacketCandidate } from '../../parsers/pfsenseFilterlog.parser';
import { readSyslog, SYSLOG_FORMAT, SYSLOG_NAME } from '../../parsers/syslogSyntax';
import type { LogDetector } from '../types';

export const syslogDetector: LogDetector = {
  id: SYSLOG_FORMAT, name: SYSLOG_NAME, matches: line => readSyslog(line) !== null && parseHaproxyHttpLine(line, 1) === null && !isFortigateTrafficCandidate(line) && !isPfsensePacketCandidate(line),
};
