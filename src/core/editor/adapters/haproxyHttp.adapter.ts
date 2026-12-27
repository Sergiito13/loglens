import { haproxyHttpParser } from '../../logs/parsers/haproxyHttp.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';

const dimensions = [
  ['haproxyFrontend', 'Frontend', 'frontend'], ['haproxyBackend', 'Backend', 'backend'],
  ['haproxyServer', 'Servidor', 'server'], ['haproxyTermination', 'Terminación', 'termination'],
] as const;
const exactFilters: EditorFilterDefinition[] = dimensions.map(([id, label, key]) => ({
  id, label, allLabel: 'Todos', options: [],
  acceptsText: value => /^\S{1,256}$/u.test(value),
  matches: (entry, value) => entry.metadata[key] === value,
}));

export const haproxyHttpEditorAdapter: EditorAdapter = {
  format: haproxyHttpParser.format, parser: haproxyHttpParser,
  problems: [], syntax: [{ pattern: /\[\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2}\.\d{3}\]/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [{
    id: 'haproxyStatus', label: 'Estado HTTP (exacto o familia)', allLabel: 'Todos los estados', options: [],
    acceptsText: value => /^(?:0|000|[1-5]\d{2}|[1-5]xx)$/u.test(value),
    matches: (entry, value) => value.endsWith('xx') ? Math.floor(Number(entry.metadata.status) / 100) === Number(value[0]) : Number(entry.metadata.status) === Number(value),
  }, ...exactFilters],
  searchValues: entry => [entry.message, entry.timestamp, entry.metadata.client, entry.metadata.frontend, entry.metadata.backend, entry.metadata.server, entry.metadata.status, entry.metadata.termination],
  inspect(entry) {
    const { timestamp, metadata } = entry;
    const status = Number(metadata.status);
    return {
      badge: status === 0 ? { label: '000 · Sin respuesta', kind: 'level-info' } : { label: 'HTTP ' + status, kind: 'http-' + Math.floor(status / 100) + 'xx' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Hora del servidor (sin zona)', value: timestamp },
        { id: 'syslogTimestamp', label: 'Recepción syslog (UTC, si consta)', value: metadata.syslogTimestamp },
        { id: 'client', label: 'Cliente y puerto', value: String(metadata.client) + ':' + metadata.port },
        { id: 'frontend', label: 'Frontend', value: metadata.frontend },
        { id: 'backend', label: 'Backend', value: metadata.backend },
        { id: 'server', label: 'Servidor', value: metadata.server },
        { id: 'status', label: 'Estado HTTP', value: status === 0 ? '000 (sin respuesta)' : status },
        { id: 'termination', label: 'Estado de terminación', value: metadata.termination },
        { id: 'requestMs', label: 'Recepción TR (ms)', value: metadata.requestMs ?? 'No medido' },
        { id: 'queueMs', label: 'Cola Tw (ms)', value: metadata.queueMs ?? 'No medido' },
        { id: 'connectMs', label: 'Conexión Tc (ms)', value: metadata.connectMs ?? 'No medido' },
        { id: 'responseMs', label: 'Respuesta Tr (ms)', value: metadata.responseMs ?? 'No medido' },
        { id: 'activeMs', label: 'Tiempo activo Ta (ms)', value: metadata.activeMs ?? (metadata.activeLowerBoundMs !== null ? '+' + metadata.activeLowerBoundMs + ' (parcial)' : 'No medido') },
        { id: 'bytes', label: 'Bytes', value: metadata.bytes ?? (metadata.bytesLowerBound !== null ? '+' + metadata.bytesLowerBound + ' (parcial)' : 'No medido') },
        { id: 'activeConnections', label: 'Conexiones activas', value: metadata.activeConnections },
        { id: 'frontendConnections', label: 'Conexiones frontend', value: metadata.frontendConnections },
        { id: 'backendConnections', label: 'Conexiones backend', value: metadata.backendConnections },
        { id: 'serverConnections', label: 'Conexiones servidor', value: metadata.serverConnections },
        { id: 'retries', label: 'Reintentos', value: metadata.retries },
        { id: 'redispatched', label: 'Redistribuido', value: metadata.redispatched },
        { id: 'serverQueue', label: 'Cola servidor', value: metadata.serverQueue },
        { id: 'backendQueue', label: 'Cola backend', value: metadata.backendQueue },
      ], actions: [],
    };
  },
};
