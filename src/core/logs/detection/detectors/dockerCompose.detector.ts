import {
  DOCKER_COMPOSE_FORMAT, DOCKER_COMPOSE_NAME, parseDockerComposeLine,
} from '../../parsers/dockerCompose.parser';
import type { LogDetector } from '../types';

export const dockerComposeDetector: LogDetector = {
  id: DOCKER_COMPOSE_FORMAT,
  name: DOCKER_COMPOSE_NAME,
  matches: (line) => parseDockerComposeLine(line, 1) !== null,
};
