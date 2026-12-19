import { CADDY_ACCESS_FORMAT, CADDY_ACCESS_NAME, readCaddyAccess } from '../../parsers/caddyAccessSyntax';
import type { LogDetector } from '../types';

export const caddyAccessDetector: LogDetector = {
  id: CADDY_ACCESS_FORMAT, name: CADDY_ACCESS_NAME, matches: line => readCaddyAccess(line) !== null,
};
