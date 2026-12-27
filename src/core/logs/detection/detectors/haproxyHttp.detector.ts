import { parseHaproxyHttpLine, HAPROXY_HTTP_FORMAT, HAPROXY_HTTP_NAME } from '../../parsers/haproxyHttp.parser';
import type { LogDetector } from '../types';

export const haproxyHttpDetector: LogDetector = {
  id: HAPROXY_HTTP_FORMAT, name: HAPROXY_HTTP_NAME, matches: line => parseHaproxyHttpLine(line, 1) !== null,
};
