import { systemdJournalJsonParser } from '../../logs/parsers/systemdJournalJson.parser';
import type { EditorAdapter } from './types';

export const SYSTEMD_JOURNAL_ERROR_FILTER = '@systemd-journal-errors';
const levels = ['emerg', 'alert', 'crit', 'error', 'warn', 'notice', 'info', 'debug', 'unknown'] as const;
const levelLabels = ['Emergencia', 'Alerta', 'Crítico', 'Error', 'Aviso', 'Notificación', 'Información', 'Depuración', 'Desconocido'];
const critical = new Set<string>(levels.slice(0, 3));
const kind = (level: string) => critical.has(level) ? 'level-crit'
  : level === 'error' ? 'level-error' : level === 'warn' ? 'level-warn' : 'level-info';
const validName = (value: string) =>
  value.length <= 256 && value.trim().length > 0 && !/[\r\n\t]/u.test(value);

export const systemdJournalJsonEditorAdapter: EditorAdapter = {
  format: systemdJournalJsonParser.format,
  parser: systemdJournalJsonParser,
  problems: [],
  filters: [
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: [
        { value: SYSTEMD_JOURNAL_ERROR_FILTER, label: 'Errores (prioridades 0–3)' },
        ...levels.map((value, i) => ({ value, label: levelLabels[i] })),
      ],
      matches: (entry, value) => value === SYSTEMD_JOURNAL_ERROR_FILTER
        ? critical.has(entry.level) || entry.level === 'error'
        : entry.level === value,
    },
    {
      id: 'service', label: 'Servicio', allLabel: 'Todos los servicios', options: [],
      acceptsText: validName,
      matches: (entry, value) => entry.metadata.service === value,
    },
    {
      id: 'hostname', label: 'Host', allLabel: 'Todos los hosts', options: [],
      acceptsText: validName,
      matches: (entry, value) => typeof entry.metadata.hostname === 'string'
        && entry.metadata.hostname.toLowerCase() === value.toLowerCase(),
    },
    {
      id: 'bootId', label: 'ID de arranque', allLabel: 'Todos los arranques', options: [],
      acceptsText: (value) => /^[a-f0-9]{32}$/iu.test(value),
      matches: (entry, value) => typeof entry.metadata.bootId === 'string'
        && entry.metadata.bootId.toLowerCase() === value.toLowerCase(),
    },
  ],
  syntax: [],
  classifyProblem: () => null,
  searchValues(entry) {
    const { service, hostname, bootId, identifier, transport, pid } = entry.metadata;
    return [entry.message, entry.level, entry.timestamp ?? undefined, service, hostname, bootId, identifier, transport, pid];
  },
  inspect(entry) {
    const { service, unit, hostname, bootId, identifier, transport, pid, priority, sourceTimestamp, cursor } = entry.metadata;
    const labelIndex = levels.findIndex((level) => level === entry.level);
    return {
      badge: { label: levelLabels[labelIndex] ?? entry.level, kind: kind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp ?? undefined },
        { id: 'sourceTimestamp', label: 'Fecha original (µs Unix)', value: sourceTimestamp },
        { id: 'service', label: 'Servicio', value: service },
        { id: 'unit', label: 'Unidad', value: unit },
        { id: 'hostname', label: 'Host', value: hostname },
        { id: 'bootId', label: 'ID de arranque', value: bootId },
        { id: 'identifier', label: 'Identificador', value: identifier },
        { id: 'transport', label: 'Transporte', value: transport },
        { id: 'pid', label: 'PID', value: pid },
        { id: 'priority', label: 'Prioridad syslog', value: priority },
      ],
      sections: typeof cursor === 'string' ? [{ id: 'cursor', label: 'Cursor del journal', text: cursor }] : [],
      actions: [],
    };
  },
};
