import { sqlServerErrorParser } from '../../logs/parsers/sqlServerError.parser';
import type { EditorAdapter } from './types';

export const sqlServerEditorAdapter: EditorAdapter = {
  format: sqlServerErrorParser.format, parser: sqlServerErrorParser, problems: [],
  syntax: [{ pattern: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{2,3}/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [
    { id: 'process', label: 'Proceso / SPID', allLabel: 'Todos los procesos', options: [],
      acceptsText: value => /^(?:Server|Logon|Backup|spid\d{1,5}s?)$/iu.test(value), matches: (entry, value) => entry.metadata.process === value },
    { id: 'severity', label: 'Severidad', allLabel: 'Todas las severidades', options: Array.from({ length: 26 }, (_, n) => ({ value: String(n), label: String(n) })),
      matches: (entry, value) => entry.metadata.severity === Number(value) },
    { id: 'errorNumber', label: 'Código', allLabel: 'Todos los códigos', options: [],
      acceptsText: value => /^\d{1,10}$/u.test(value), matches: (entry, value) => entry.metadata.errorNumber === Number(value) },
  ],
  searchValues: entry => [entry.message, entry.timestamp, entry.metadata.process, entry.metadata.errorNumber, entry.metadata.severity, entry.metadata.state],
  inspect(entry) {
    return { badge: { label: entry.level === 'UNKNOWN' ? 'Sin severidad' : 'Severidad ' + entry.metadata.severity,
      kind: entry.level === 'ERROR' ? 'level-error' : 'level-info' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Hora del servidor (sin zona)', value: entry.timestamp },
        { id: 'process', label: 'Proceso', value: entry.metadata.process },
        { id: 'spid', label: 'SPID', value: entry.metadata.spid },
        { id: 'errorNumber', label: 'Código de error', value: entry.metadata.errorNumber },
        { id: 'severity', label: 'Severidad', value: entry.metadata.severity },
        { id: 'state', label: 'Estado', value: entry.metadata.state },
      ], actions: [] };
  },
};
