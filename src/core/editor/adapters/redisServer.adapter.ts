import { REDIS_TOPICS, redisTopic, redisMemorySample } from '../../logs/analysis/redisServerSummary';
import { REDIS_LEVELS, REDIS_ROLES, redisServerParser } from '../../logs/parsers/redisServer.parser';
import type { EditorAdapter } from './types';

export const redisServerEditorAdapter: EditorAdapter = {
  format: redisServerParser.format,
  parser: redisServerParser,
  problems: [],
  syntax: [{ pattern: /^\d+:[MSCX] \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2}\.\d{3}/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [
    { id: 'redisRecord', label: 'Registro Redis', allLabel: 'Todos los registros',
      options: [{value:'valid',label:'Registros válidos'},{value:'recognized',label:'Eventos operativos reconocidos'},{value:'memory-sample',label:'Muestras de memoria'}],
      matches: (entry, value) => value === 'valid' || (value === 'recognized' && redisTopic(entry) !== undefined) || (value === 'memory-sample' && redisMemorySample(entry) !== null) },
    { id: 'redisTopic', label: 'Evento operativo', allLabel: 'Todos los eventos operativos',
      options: Object.entries(REDIS_TOPICS).map(([value,label])=>({value,label})),
      matches: (entry,value) => redisTopic(entry) === value },
    { id: 'redisLevel', label: 'Nivel Redis', allLabel: 'Todos los niveles',
      options: Object.values(REDIS_LEVELS).map(value => ({ value, label: value })),
      matches: (entry, value) => entry.level === value },
    { id: 'role', label: 'Rol Redis', allLabel: 'Todos los roles',
      options: Object.entries(REDIS_ROLES).map(([value, name]) => ({ value, label: value + ' · ' + name })),
      matches: (entry, value) => entry.metadata.role === value },
    { id: 'pid', label: 'PID', allLabel: 'Todos los PID', options: [],
      acceptsText: value => /^[1-9]\d{0,9}$/u.test(value),
      matches: (entry, value) => entry.metadata.pid === value },
  ],
  searchValues: entry => [entry.message, entry.timestamp, entry.metadata.pid, entry.metadata.role, entry.metadata.roleName, entry.level, entry.metadata.symbol],
  inspect(entry) {
    return {
      badge: { label: entry.level, kind: entry.level === 'WARNING' ? 'level-warn' : 'level-info' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Hora del servidor (sin zona)', value: entry.timestamp },
        { id: 'pid', label: 'PID', value: entry.metadata.pid },
        { id: 'role', label: 'Rol', value: String(entry.metadata.role) + ' · ' + entry.metadata.roleName },
        { id: 'level', label: 'Nivel explícito', value: entry.level },
        { id: 'symbol', label: 'Marcador original', value: entry.metadata.symbol },
      ],
      actions: [],
    };
  },
};
