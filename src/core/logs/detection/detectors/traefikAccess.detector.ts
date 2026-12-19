import { readTraefikAccess, TRAEFIK_ACCESS_FORMAT, TRAEFIK_ACCESS_NAME } from '../../parsers/traefikAccessSyntax';
import type { LogDetector } from '../types';

export const traefikAccessDetector: LogDetector = {
  id: TRAEFIK_ACCESS_FORMAT, name: TRAEFIK_ACCESS_NAME,
  matches: line => readTraefikAccess(line) !== null,
};
