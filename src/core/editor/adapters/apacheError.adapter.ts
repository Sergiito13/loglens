import { APACHE_LEVELS, apacheServerHour, isApacheCritical, isApacheFailure } from '../../logs/analysis/apacheErrorDashboardSummary';
import { apacheErrorParser } from '../../logs/parsers/apacheError.parser';
import type { EditorAdapter } from './types';

const levels = APACHE_LEVELS;
const modulePattern = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/u;
const codePattern = /^AH\d{5}$/u;
const levelKind = (level: string) => isApacheFailure(level)
  ? 'level-error' : level === 'warn' ? 'level-warn' : 'level-info';

export const apacheErrorEditorAdapter: EditorAdapter = {
  format: apacheErrorParser.format,
  parser: apacheErrorParser,
  problems: [],
  filters: [
    { id: 'severity', label: 'Gravedad', allLabel: 'Todas las gravedades',
      options: [{ value: 'failure', label: 'Solo errores' }, { value: 'critical', label: 'Críticos' }, { value: 'recognized', label: 'Registros válidos' }],
      matches: (entry, value) => value === 'recognized' || (value === 'critical' ? isApacheCritical(entry.level) : value === 'failure' && isApacheFailure(entry.level)) },
    { id: 'serverHour', label: 'Hora del servidor', allLabel: 'Todas las horas',
      options: Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: String(hour).padStart(2, '0') + ':00' })),
      matches: (entry, value) => apacheServerHour(entry.timestamp) === Number(value) },
    { id: 'level', label: 'Nivel', allLabel: 'Todos los niveles',
      options: levels.map((value) => ({ value, label: value })), matches: (entry, value) => entry.level === value },
    { id: 'module', label: 'Módulo', allLabel: 'Todos los módulos', options: [],
      acceptsText: (value) => modulePattern.test(value),
      matches: (entry, value) => String(entry.metadata.module).toLowerCase() === value.toLowerCase() },
    { id: 'apacheCode', label: 'Código AH', allLabel: 'Todos los códigos', options: [],
      acceptsText: (value) => codePattern.test(value.toUpperCase()),
      matches: (entry, value) => entry.metadata.code === value.toUpperCase() },
  ],
  syntax: [
    { pattern: /^\[[^\]\r\n]{20,40}\]/g, kind: 'date' },
    { pattern: /(?<=^\[[^\]\r\n]{20,40}\][ \t]+\[[A-Za-z0-9_.-]+:)(?:emerg|alert|crit|error|warn|notice|info|debug|trace[1-8])(?=\])/g, kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  searchValues: (entry) => [entry.message, entry.timestamp, entry.level, entry.metadata.module,
    entry.metadata.code, entry.metadata.client, entry.metadata.remote, entry.metadata.sourceLocation,
    entry.metadata.status, entry.metadata.processId, entry.metadata.threadId],
  inspect(entry) {
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Hora del servidor (sin zona)', value: entry.timestamp },
        { id: 'module', label: 'Módulo', value: entry.metadata.module },
        { id: 'apacheCode', label: 'Código AH', value: entry.metadata.code },
        { id: 'client', label: 'Cliente', value: entry.metadata.client },
        { id: 'remote', label: 'Extremo remoto', value: entry.metadata.remote },
        { id: 'status', label: 'Estado del sistema', value: entry.metadata.status },
        { id: 'sourceLocation', label: 'Origen del diagnóstico', value: entry.metadata.sourceLocation },
        { id: 'pid', label: 'Proceso (PID)', value: entry.metadata.processId },
        { id: 'tid', label: 'Hilo (TID)', value: entry.metadata.threadId },
      ],
      actions: [],
    };
  },
};
