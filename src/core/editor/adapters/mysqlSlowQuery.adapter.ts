import { mysqlSlowQueryParser } from '../../logs/parsers/mysqlSlowQuery.parser';
import type { EditorAdapter } from './types';

const textField = /^[^\p{Cc}]{1,128}$/u;
const thread = /^\d{1,20}$/u;
const duration = /^\d{1,9}(?:\.\d{1,3})?$/u;
const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

function formatMicros(value: unknown): string | undefined {
  return typeof value === 'number' ? nf.format(value / 1_000) + ' ms' : undefined;
}

export const mysqlSlowQueryEditorAdapter: EditorAdapter = {
  format: mysqlSlowQueryParser.format,
  parser: mysqlSlowQueryParser,
  problems: [],
  filters: [
    {
      id: 'statementKind', label: 'Tipo', allLabel: 'Todos los tipos',
      options: [{ value: 'sql', label: 'SQL' }, { value: 'administrator-command', label: 'Comando administrativo' }],
      matches: (entry, value) => entry.metadata.statementKind === value,
    },
    {
      id: 'database', label: 'Base de datos', allLabel: 'Todas las bases de datos', options: [],
      acceptsText: (value) => textField.test(value),
      matches: (entry, value) => entry.metadata.database === value,
    },
    {
      id: 'threadId', label: 'Hilo', allLabel: 'Todos los hilos', options: [],
      acceptsText: (value) => thread.test(value),
      matches: (entry, value) => entry.metadata.threadId === value,
    },
    {
      id: 'minQueryMs', label: 'Duración mínima (ms)', allLabel: 'Cualquier duración', options: [],
      acceptsText: (value) => duration.test(value),
      matches: (entry, value) => {
        if (typeof entry.metadata.queryTimeUs !== 'number') return false;
        const [ms, fraction = ''] = value.split('.');
        return entry.metadata.queryTimeUs >= Number(ms) * 1_000 + Number(fraction.padEnd(3, '0'));
      },
    },
  ],
  syntax: [
    { pattern: /^# Time:\s+\S+/g, kind: 'date' },
    { pattern: /\b(?:Query_time|Lock_time|Rows_sent|Rows_examined):/g, kind: 'level-info' },
  ],
  classifyProblem: () => null,
  searchValues(entry) {
    const { userHost, database, threadId, sourceTimestamp } = entry.metadata;
    return [userHost, database, threadId, sourceTimestamp];
  },
  inspect(entry) {
    const { sourceTimestamp, userHost, database, threadId, queryTimeUs, lockTimeUs, rowsSent, rowsExamined,
      endLineNumber, previewTruncated, statementKind } = entry.metadata;
    return {
      badge: { label: statementKind === 'administrator-command' ? 'Administrativo' : 'Consulta lenta', kind: 'level-info' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha original', value: sourceTimestamp },
        { id: 'database', label: 'Base de datos indicada', value: database },
        { id: 'thread', label: 'Hilo', value: threadId },
        { id: 'userHost', label: 'Usuario y host', value: userHost },
        { id: 'queryTime', label: 'Duración', value: formatMicros(queryTimeUs) },
        { id: 'lockTime', label: 'Espera de bloqueo', value: formatMicros(lockTimeUs) },
        { id: 'rowsSent', label: 'Filas enviadas', value: rowsSent },
        { id: 'rowsExamined', label: 'Filas examinadas', value: rowsExamined },
        { id: 'endLine', label: 'Última línea del registro', value: endLineNumber },
        ...(previewTruncated ? [{ id: 'preview', label: 'SQL', value: 'Vista parcial. El archivo conserva todo el texto.' }] : []),
      ],
      actions: [],
    };
  },
};
