import type { LogEntry, LogParser } from './types';

export const DOCKER_COMPOSE_FORMAT = 'docker-compose';
export const DOCKER_COMPOSE_NAME = 'Docker Compose';

// The CLI prints the displayed container name, not a canonical service label.
const composeLine = /^([a-zA-Z0-9][a-zA-Z0-9_.-]*)[ \t]+\| (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})(?: (.*))?$/u;

export function parseDockerComposeLine(raw: string, lineNumber: number): LogEntry | null {
  const match = composeLine.exec(raw);
  if (!match) return null;
  const [, container, dateTime, fraction = '', offset, message = ''] = match;

  // Date alone silently rolls dates such as February 30 into the next month.
  const wallTime = new Date(dateTime + 'Z');
  if (!Number.isFinite(wallTime.getTime()) || wallTime.toISOString().slice(0, 19) !== dateTime) {
    return null;
  }
  const instant = new Date(dateTime + offset);
  if (!Number.isFinite(instant.getTime()) || instant.getUTCFullYear() < 0 || instant.getUTCFullYear() > 9999) {
    return null;
  }

  return {
    format: DOCKER_COMPOSE_FORMAT,
    lineNumber,
    timestamp: instant.toISOString().slice(0, 19) + fraction + 'Z',
    // Compose combines stdout and stderr. Neither provides a severity here.
    level: 'UNKNOWN',
    message,
    raw,
    metadata: { container },
  };
}

export const dockerComposeParser: LogParser = {
  format: DOCKER_COMPOSE_FORMAT,
  parseLine: parseDockerComposeLine,
};
