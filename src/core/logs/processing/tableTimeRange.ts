import { PHP_ERROR_FORMAT, isPhpError } from '../parsers/phpError.parser';
import { ELASTICSEARCH_SERVER_FORMAT, isElasticsearchError } from '../parsers/elasticsearchServer.parser';
import { RABBITMQ_JSON_FORMAT, isRabbitmqError } from '../parsers/rabbitmqJson.parser';
import { MONGODB_JSON_FORMAT, isMongoError } from '../parsers/mongodbJson.parser';
import { SQL_SERVER_FORMAT } from '../parsers/sqlServerError.parser';
import { JOOMLA_FORMAT, isJoomlaError } from '../parsers/joomlaSyntax';
import { SYSLOG_FORMAT } from '../parsers/syslogSyntax';
import { NEXTCLOUD_FORMAT } from '../parsers/nextcloudSyntax';
import { CADDY_ACCESS_FORMAT } from '../parsers/caddyAccessSyntax';
import { IIS_W3C_FORMAT } from '../parsers/iisW3cSyntax';
import { LARAVEL_FORMAT } from '../parsers/laravel.parser';
import type { LogEntry } from '../parsers/types';

export type TableTimeRange = Readonly<{
  from: string;
  through: string;
  kind?: 'error-peak' | 'http-5xx-peak' | 'laravel-error-peak' | 'nextcloud-error-peak' | 'syslog-error-peak' | 'joomla-error-peak' | 'sql-server-error-peak' | 'mongodb-error-peak' | 'elasticsearch-error-peak' | 'rabbitmq-error-peak' | 'php-error-peak';
}>;

export function createErrorPeakRange(start: number, end: number): TableTimeRange {
  const second = (time: number) => new Date(time).toISOString().slice(0, 19);
  return { kind: 'error-peak', from: second(start), through: second(end) };
}

export function createHttp5xxPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'http-5xx-peak' };
}

export function createLaravelErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'laravel-error-peak' };
}

export function createNextcloudErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'nextcloud-error-peak' };
}

export function createSqlServerErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'sql-server-error-peak' };
}

export function createJoomlaErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'joomla-error-peak' };
}

export function createSyslogErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'syslog-error-peak' };
}

export function createRabbitmqErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'rabbitmq-error-peak' };
}

export function createMongoErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'mongodb-error-peak' };
}

export function createElasticsearchErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'elasticsearch-error-peak' };
}

export function createPhpErrorPeakRange(start: number, end: number): TableTimeRange {
  return { ...createErrorPeakRange(start, end), kind: 'php-error-peak' };
}

export function isWithinErrorPeak(entry: LogEntry, { from, through, kind }: TableTimeRange) {
  if (kind === 'php-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === PHP_ERROR_FORMAT && isPhpError(entry.level) && entry.timestamp?.endsWith('Z') === true &&
      timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'elasticsearch-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === ELASTICSEARCH_SERVER_FORMAT && isElasticsearchError(entry.level) && timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'rabbitmq-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === RABBITMQ_JSON_FORMAT && isRabbitmqError(entry.level) && timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'mongodb-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === MONGODB_JSON_FORMAT && isMongoError(entry.level) && timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'sql-server-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === SQL_SERVER_FORMAT && entry.level === 'ERROR' && timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'joomla-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === JOOMLA_FORMAT && isJoomlaError(entry.level) && timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'syslog-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    const severity = entry.metadata.severity;
    return entry.format === SYSLOG_FORMAT && typeof severity === 'number' && severity <= 3 &&
      timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'nextcloud-error-peak') {
    const timestamp = entry.timestamp?.slice(0, 19);
    return entry.format === NEXTCLOUD_FORMAT && (entry.level === 'ERROR' || entry.level === 'FATAL') &&
      timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'http-5xx-peak') {
    const { status } = entry.metadata;
    const timestamp = entry.timestamp?.slice(0, 19);
    return (entry.format === 'http-access' || entry.format === IIS_W3C_FORMAT || entry.format === CADDY_ACCESS_FORMAT) && typeof status === 'number' && status >= 500 && status <= 599 &&
      timestamp != null && timestamp >= from && timestamp <= through;
  }
  if (kind === 'laravel-error-peak' && entry.format !== LARAVEL_FORMAT) return false;
  return entry.level === (kind === 'laravel-error-peak' ? 'ERROR' : 'error') && entry.timestamp !== null &&
    entry.timestamp >= from && entry.timestamp <= through;
}

export function formatTableTimeRange({ from, through }: TableTimeRange) {
  if (from.slice(0, 10) === through.slice(0, 10)) return `${from.slice(11)}–${through.slice(11)}`;
  const label = (minute: string) =>
    `${minute.slice(8, 10)}/${minute.slice(5, 7)}/${minute.slice(0, 4)} ${minute.slice(11)}`;
  return `${label(from)} – ${label(through)}`;
}
