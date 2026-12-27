import { isPostgresqlError, postgresqlClock, postgresqlTiming, postgresqlWindow } from '../../logs/analysis/postgresqlDashboardSummary';
import { postgresqlJsonParser } from '../../logs/parsers/postgresqlJson.parser';
import type { LogEntry } from '../../logs/parsers/types';
import type { EditorAdapter } from './types';

export const POSTGRESQL_ERROR_FILTER = '@postgres-errors';
const levels = ['DEBUG', 'INFO', 'NOTICE', 'WARNING', 'ERROR', 'LOG', 'FATAL', 'PANIC'];
const sqlState = /^[A-Z0-9]{5}$/u;
const validLevel = /^[\p{L}][\p{L}\p{M}0-9 -]{0,63}$/u;
const levelKind = (level: string) => {
  if (level === 'FATAL' || level === 'PANIC') return 'level-crit';
  if (level === 'WARNING') return 'level-warn';
  return level === 'ERROR' ? 'level-error' : 'level-info';
};

export const postgresqlJsonEditorAdapter: EditorAdapter = {
  format: postgresqlJsonParser.format,
  parser: postgresqlJsonParser,
  problems: [],
  filters: [
    {
      id: 'pgRecord', label: 'Registro', allLabel: 'Todos los registros', options: [
        { value: 'valid', label: 'Registros válidos' },
        { value: 'timed', label: 'Consultas con duración' },
        { value: 'incident', label: 'Errores y avisos' },
      ],
      matches: (entry, value) => value === 'valid' || (value === 'timed' ? postgresqlTiming(entry) !== null :
        value === 'incident' && (isPostgresqlError(entry.level) || entry.level === 'WARNING')),
    },
    {
      id: 'pgWindow', label: 'Tramo PostgreSQL', allLabel: 'Todos los tramos', options: [],
      acceptsOption: (value) => postgresqlWindow(value) !== null,
      matches: (entry, value) => {
        const window = postgresqlWindow(value), position = postgresqlClock(entry);
        return !!window && !!position && window.clock === position.clock &&
          position.time >= window.start && position.time < window.end;
      },
    },
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: [{ value: POSTGRESQL_ERROR_FILTER, label: 'Errores (ERROR, FATAL, PANIC)' },
        ...levels.map((value) => ({ value, label: value }))],
      acceptsOption: (value) => validLevel.test(value),
      matches: (entry, value) => value === POSTGRESQL_ERROR_FILTER ? isPostgresqlError(entry.level) : entry.level === value,
    },
    {
      id: 'sqlState', label: 'SQLSTATE', allLabel: 'Todos los códigos SQLSTATE', options: [],
      acceptsText: (value) => sqlState.test(value),
      matches: (entry, value) => entry.metadata.sqlState === value,
    },
    {
      id: 'database', label: 'Base de datos', allLabel: 'Todas las bases de datos', options: [],
      acceptsText: (value) => value.length > 0 && value.length <= 256 && !/[\r\n]/u.test(value),
      matches: (entry, value) => entry.metadata.database === value,
    },
  ],
  syntax: [
    { pattern: /(?<="timestamp":\s*")\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} +[^"]+/g, kind: 'date' },
    { pattern: /(?<="error_severity":\s*")(?:DEBUG|INFO|NOTICE|WARNING|ERROR|LOG|FATAL|PANIC)(?=")/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  searchValues(entry: LogEntry) {
    const { statement, internalQuery, detail, hint, context, database, sqlState, applicationName, sessionId, user } = entry.metadata;
    return [entry.message, entry.level, entry.timestamp, statement, internalQuery, detail, hint, context,
      database, sqlState, applicationName, sessionId, user];
  },
  inspect(entry) {
    const { sourceTimestamp, sqlState: code, database, user, applicationName, sessionId, sessionLine, pid,
      backendType, statement, internalQuery, detail, hint, context } = entry.metadata;
    const sections = [
      { id: 'statement', label: 'Consulta SQL', text: statement },
      { id: 'internalQuery', label: 'Consulta interna', text: internalQuery },
      { id: 'detail', label: 'Detalle', text: detail },
      { id: 'hint', label: 'Sugerencia', text: hint },
      { id: 'context', label: 'Contexto', text: context },
    ].flatMap(({ id, label, text }) => typeof text === 'string' && text ? [{ id, label, text }] : []);
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha original', value: sourceTimestamp },
        { id: 'code', label: 'SQLSTATE', value: code },
        { id: 'database', label: 'Base de datos', value: database },
        { id: 'user', label: 'Usuario', value: user },
        { id: 'application', label: 'Aplicación', value: applicationName },
        { id: 'session', label: 'Sesión', value: sessionId },
        { id: 'sessionLine', label: 'Registro de sesión', value: sessionLine },
        { id: 'pid', label: 'PID', value: pid },
        { id: 'backend', label: 'Tipo de proceso', value: backendType },
      ],
      sections,
      actions: [],
    };
  },
};
