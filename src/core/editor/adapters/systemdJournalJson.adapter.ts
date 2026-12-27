import { isSystemdJournalBootId, isSystemdJournalError, isSystemdJournalService, systemdJournalJsonParser } from '../../logs/parsers/systemdJournalJson.parser';
import type { EditorAdapter } from './types';

export const SYSTEMD_JOURNAL_ERROR_FILTER = '@systemd-journal-errors';
const levels = ['emerg', 'alert', 'crit', 'error', 'warn', 'notice', 'info', 'debug', 'unknown'] as const;
const levelLabels = ['Emergencia', 'Alerta', 'Crítico', 'Error', 'Aviso', 'Notificación', 'Información', 'Depuración', 'Desconocido'];
const critical = new Set<string>(levels.slice(0, 3));
const kind = (level: string) => critical.has(level) ? 'level-crit'
  : level === 'error' ? 'level-error' : level === 'warn' ? 'level-warn' : 'level-info';

function journalWindow(value: string) {
  if (!/^-?\d{1,16}:-?\d{1,16}$/u.test(value)) return null;
  const [start,end] = value.split(':').map(Number);
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start ? {start,end} : null;
}

export const systemdJournalJsonEditorAdapter: EditorAdapter = {
  format: systemdJournalJsonParser.format,
  parser: systemdJournalJsonParser,
  problems: [],
  filters: [
    { id: 'journalRecord', label: 'Registro', allLabel: 'Todos los registros',
      options: [{value:'valid',label:'Registros válidos'},{value:'incident',label:'Errores y avisos'}],
      matches: (entry, value) => value === 'valid' || (value === 'incident' && (isSystemdJournalError(entry.level) || entry.level === 'warn')) },
    { id: 'journalWindow', label: 'Tramo UTC', allLabel: 'Todos los tramos', options: [],
      acceptsOption: value => journalWindow(value) !== null,
      matches: (entry, value) => {
        const window = journalWindow(value), time = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
        return !!window && time >= window.start && time < window.end && (isSystemdJournalError(entry.level) || entry.level === 'warn');
      }},
    {
      id: 'level', label: 'Nivel', allLabel: 'Nivel: todos',
      options: [
        { value: SYSTEMD_JOURNAL_ERROR_FILTER, label: 'Errores (prioridades 0–3)' },
        ...levels.map((value, i) => ({ value, label: levelLabels[i] })),
      ],
      matches: (entry, value) => value === SYSTEMD_JOURNAL_ERROR_FILTER
        ? isSystemdJournalError(entry.level)
        : entry.level === value,
    },
    {
      id: 'service', label: 'Servicio', allLabel: 'Todos los servicios', options: [],
      acceptsText: isSystemdJournalService,
      matches: (entry, value) => entry.metadata.service === value,
    },
    {
      id: 'hostname', label: 'Host', allLabel: 'Todos los hosts', options: [],
      acceptsText: isSystemdJournalService,
      matches: (entry, value) => typeof entry.metadata.hostname === 'string'
        && entry.metadata.hostname.toLowerCase() === value.toLowerCase(),
    },
    {
      id: 'bootId', label: 'ID de arranque', allLabel: 'Todos los arranques', options: [],
      acceptsText: isSystemdJournalBootId,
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
