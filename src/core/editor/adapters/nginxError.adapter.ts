import { nginxErrorParser } from '../../logs/parsers/nginxError.parser';
import { NGINX_PROBLEM_PATTERNS } from '../../logs/analysis/nginxProblemPatterns';
import { nginxBackend } from '../../logs/analysis/nginxBackends';
import type { EditorAdapter, EditorInspectorAction } from './types';

export const nginxErrorEditorAdapter: EditorAdapter = {
  format: nginxErrorParser.format,
  parser: nginxErrorParser,
  problems: NGINX_PROBLEM_PATTERNS,
  filters: [
    {
      id: 'severity',
      label: 'Severidad',
      allLabel: 'Severidad: todas',
      options: [
        { value: 'critical', label: 'Críticos (CRIT, ALERT, EMERG)' },
        ...['debug', 'info', 'notice', 'warn', 'error', 'crit', 'alert', 'emerg'].map((value) => ({ value, label: value.toUpperCase() })),
      ],
      matches: (entry, value) => value === 'critical'
        ? ['crit', 'alert', 'emerg'].includes(entry.level)
        : entry.level === value,
    },
  ],
  syntax: [
    { pattern: /\b\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}\b/g, kind: 'date' },
    { pattern: /\[(?:debug|info|notice|warn|error|crit|alert|emerg)\]/g, kind: (match) => `level-${match[0].slice(1, -1)}` },
    { pattern: /\b\d+#\d+\b|\*\d+/g, kind: 'id' },
    { pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, kind: 'ip' },
    { pattern: /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|CONNECT|TRACE)\b/g, kind: 'method' },
    { pattern: /(?:https?:\/\/[^\s",]+|\/[\w./?&=%~:@+-]+)/g, kind: 'path' },
  ],
  inspect(entry) {
    const field = (name: string) => entry.message.match(new RegExp(`(?:^|,\\s*)${name}:\\s*(?:"([^"]*)"|([^,]*))`, 'i'))?.slice(1).find((value) => value !== undefined)?.trim();
    const client = field('client');
    const upstream = field('upstream');
    const backendEndpoint = nginxBackend(entry) ?? undefined;
    const actions: EditorInspectorAction[] = [];
    if (client) actions.push({ id: 'client', label: 'Buscar IP en el archivo', query: client });
    if (upstream && !backendEndpoint) actions.push({ id: 'upstream', label: 'Buscar upstream en el archivo', query: upstream });
    return {
      badge: { label: entry.level.toUpperCase(), kind: `level-${entry.level}` },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha', value: entry.timestamp?.replace('T', ' ') },
        { id: 'pid', label: 'PID', value: entry.metadata.processId },
        { id: 'thread', label: 'Hilo', value: entry.metadata.threadId },
        { id: 'connection', label: 'Conexión', value: entry.metadata.connectionId },
        { id: 'client', label: 'Cliente', value: client },
        { id: 'request', label: 'Solicitud', value: field('request') },
        { id: 'upstream', label: 'Upstream', value: upstream, backendEndpoint },
        { id: 'host', label: 'Host', value: field('host') },
        { id: 'server', label: 'Servidor', value: field('server') },
      ],
      actions,
    };
  },
  classifyProblem(entry) {
    return NGINX_PROBLEM_PATTERNS.find(({ test }) => test.test(entry.message))?.id ?? null;
  },
};
