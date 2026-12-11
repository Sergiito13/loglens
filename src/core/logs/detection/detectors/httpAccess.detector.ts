import { HTTP_ACCESS_FORMAT, parseHttpAccessLine } from '../../parsers/httpAccess.parser';
import type { LogDetector } from '../types';

export const httpAccessDetector: LogDetector = {
  id: HTTP_ACCESS_FORMAT,
  name: 'HTTP Access',
  matches: (line) => parseHttpAccessLine(line, 1) !== null,
};
