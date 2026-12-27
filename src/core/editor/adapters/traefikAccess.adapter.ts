import { traefikAccessParser } from '../../logs/parsers/traefikAccess.parser';
import type { LogMetadataValue } from '../../logs/parsers/types';
import type { EditorAdapter } from './types';

const families = ['1xx', '2xx', '3xx', '4xx', '5xx'].map(value => ({ value, label: value }));

function statusMatches(status: LogMetadataValue | undefined, family: string) {
  return typeof status === 'number' && String(Math.floor(status / 100)) + 'xx' === family;
}

export const traefikAccessEditorAdapter: EditorAdapter = {
  format: traefikAccessParser.format,
  parser: traefikAccessParser,
  problems: [],
  syntax: [],
  classifyProblem: () => null,
  filters: [
    {id:'traefikRecord',label:'Registro',allLabel:'Todos los registros',options:[{value:'valid',label:'Peticiones válidas'},{value:'timed',label:'Con duración'},{value:'retry',label:'Con reintento'},{value:'non5xx',label:'Cliente no 5xx'}],matches:({metadata},value)=>value==='valid'||(value==='timed'&&typeof metadata.durationMs==='number')||(value==='retry'&&typeof metadata.retries==='number'&&metadata.retries>0)||(value==='non5xx'&&typeof metadata.downstreamStatus==='number'&&metadata.downstreamStatus<500)},
    {id:'traefikRoute',label:'Método y ruta',allLabel:'Todas las rutas',options:[],acceptsOption:value=>value.length>0&&value.length<=2081&&!/[\r\n]/u.test(value),
      matches:(entry,value)=>entry.message===value},
    { id: 'downstreamStatus', label: 'HTTP al cliente', allLabel: 'Cliente: todos', options: families,
      matches: ({ metadata }, value) => statusMatches(metadata.downstreamStatus, value) },
    { id: 'originStatus', label: 'Resultado del proxy', allLabel: 'Origen: todos',
      options: [{ value: 'zero', label: '0 (sin proxy al backend)' }, { value: 'missing', label: 'Sin dato' }, ...families],
      matches: ({ metadata }, value) => value === 'missing' ? metadata.originStatus === undefined :
        value === 'zero' ? metadata.originStatus === 0 : statusMatches(metadata.originStatus, value) },
    ...(['router', 'service'] as const).map(id => ({
      id, label: id === 'router' ? 'Router' : 'Servicio', allLabel: 'Todos', options: [],
      acceptsText: (value: string) => value.length <= 256 && value === value.trim() && value.length > 0 && !/[\r\n]/u.test(value),
      matches: (entry: Parameters<EditorAdapter['inspect']>[0], value: string) => entry.metadata[id] === value,
    })),
  ],
  searchValues: ({ message, metadata }) => [message, metadata.router, metadata.service],
  inspect(entry) {
    const { timestamp, metadata } = entry;
    const { downstreamStatus, originStatus } = metadata;
    return {
      badge: typeof downstreamStatus === 'number'
        ? { label: 'HTTP ' + downstreamStatus, kind: 'http-' + Math.floor(downstreamStatus / 100) + 'xx' }
        : undefined,
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: timestamp },
        { id: 'downstreamStatus', label: 'HTTP al cliente', value: downstreamStatus },
        { id: 'originStatus', label: 'Resultado del proxy', value: originStatus === 0 ? '0 (sin proxy al backend)' : originStatus ?? 'Sin dato' },
        { id: 'router', label: 'Router', value: metadata.router },
        { id: 'service', label: 'Servicio', value: metadata.service },
        { id: 'durationMs', label: 'Duración total (ms)', value: metadata.durationMs },
        { id: 'originDurationMs', label: 'Duración de origen (ms)', value: metadata.originDurationMs },
        { id: 'retries', label: 'Reintentos', value: metadata.retries },
      ],
      actions: [],
    };
  },
};
