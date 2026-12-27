import { AUDIT_HOST, AUDIT_OUTCOMES, AUDIT_RECORD_TYPE, linuxAuditdParser } from '../../logs/parsers/linuxAuditd.parser';
import type { EditorAdapter, EditorInspectorAction } from './types';

function exactEvent(value: string): boolean {
  if (value.length > 300) return false;
  try {
    const key: unknown = JSON.parse(value);
    return Array.isArray(key) && key.length === 2 && (key[0] === null || (typeof key[0] === 'string' && AUDIT_HOST.test(key[0]))) &&
      typeof key[1] === 'string' && /^\d{1,12}\.\d{3}:\d{1,20}$/u.test(key[1]) && JSON.stringify(key) === value;
  } catch { return false; }
}

const outcomes = { success: 'Éxito', failure: 'Fallo', mixed: 'Contradictorio', unknown: 'Sin resultado' };
export const linuxAuditdEditorAdapter: EditorAdapter = {
  format: linuxAuditdParser.format,
  parser: linuxAuditdParser,
  problems: [],
  syntax: [
    { pattern: /(?<=msg=audit\()\d{1,12}\.\d{3}:\d{1,20}(?=\):)/gu, kind: 'date' },
    { pattern: /(?<=^|\s)type=[A-Z][A-Z0-9_]{0,63}(?=\s)/gu, kind: 'level-info' },
  ],
  classifyProblem: () => null,
  filters: [
    { id: 'auditType', label: 'Tipo Auditd', allLabel: 'Todos los tipos', options: [],
      acceptsText: value => AUDIT_RECORD_TYPE.test(value), matches: (entry, value) => entry.metadata.recordType === value },
    { id: 'auditHost', label: 'Host Auditd', allLabel: 'Todos los hosts', options: [],
      acceptsText: value => AUDIT_HOST.test(value), matches: (entry, value) => entry.metadata.host === value },
    { id: 'auditEvent', label: 'Clave Auditd (host, ID)', allLabel: 'Todos los eventos', options: [],
      acceptsText: exactEvent, matches: (entry, value) => entry.metadata.eventKey === value },
    { id: 'auditOutcome', label: 'Resultado del registro', allLabel: 'Todos los resultados',
      options: AUDIT_OUTCOMES.map(value => ({ value, label: outcomes[value] })),
      matches: (entry, value) => entry.metadata.outcome === value },
  ],
  searchValues: entry => [entry.message, entry.timestamp, ...Object.values(entry.metadata), entry.raw],
  inspect(entry) {
    const { recordType, auditId, host, eventKey, outcome } = entry.metadata;
    const actions: EditorInspectorAction[] = [];
    if (typeof eventKey === 'string' && exactEvent(eventKey)) actions.push({ id: 'audit-event', label: 'Ver registros de este evento', filters: { auditEvent: eventKey } });
    if (typeof recordType === 'string' && AUDIT_RECORD_TYPE.test(recordType)) actions.push({ id: 'audit-type', label: 'Ver este tipo', filters: { auditType: recordType } });
    if (typeof host === 'string' && AUDIT_HOST.test(host)) actions.push({ id: 'audit-host', label: 'Ver este host', filters: { auditHost: host } });
    return { badge: { label: String(recordType), kind: 'level-info' }, message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'recordType', label: 'Tipo del registro', value: recordType },
        { id: 'auditId', label: 'ID nativo del evento', value: auditId },
        { id: 'host', label: 'Host explícito', value: host },
        { id: 'eventKey', label: 'Clave de agrupación', value: eventKey },
        { id: 'outcome', label: 'Resultado de este registro (no severidad)', value: typeof outcome === 'string' && Object.hasOwn(outcomes, outcome) ? outcomes[outcome as keyof typeof outcomes] : 'Sin resultado' },
      ], actions };
  },
};
