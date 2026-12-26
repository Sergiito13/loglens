import { parseRedisServerLine, REDIS_SERVER_FORMAT, REDIS_SERVER_NAME } from '../../parsers/redisServer.parser';
import type { LogDetector } from '../types';

export const redisServerDetector: LogDetector = {
  id: REDIS_SERVER_FORMAT,
  name: REDIS_SERVER_NAME,
  matches: line => parseRedisServerLine(line, 1) !== null,
};
