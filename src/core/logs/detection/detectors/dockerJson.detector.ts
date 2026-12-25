import { DOCKER_JSON_FORMAT, DOCKER_JSON_NAME, parseDockerJsonLine } from '../../parsers/dockerJson.parser';
import type { LogDetector } from '../types';
export const dockerJsonDetector: LogDetector = {
  id: DOCKER_JSON_FORMAT, name: DOCKER_JSON_NAME, matches: line => parseDockerJsonLine(line, 1) !== null,
};
