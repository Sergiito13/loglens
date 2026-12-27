import { HAPROXY_PHASES } from '../../logs/analysis/haproxyHttpSummary';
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

function windowRange(value:string){
  if(!/^-?\d{1,16}:-?\d{1,16}$/u.test(value))return null;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>start?[start,end] as const:null;
}

export const haproxyHttpEditorAdapter: EditorAdapter = {
  format: haproxyHttpParser.format, parser: haproxyHttpParser,
  problems: [], syntax: [{ pattern: /\[\d{2}\/[A-Z][a-z]{2}\/\d{4}:\d{2}:\d{2}:\d{2}\.\d{3}\]/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [
    {id:'haproxyRecord',label:'Registro HAProxy',allLabel:'Todos los registros',options:[{value:'valid',label:'Peticiones válidas'},{value:'queued',label:'Con cola'},{value:'retried',label:'Con reintento'},{value:'partial',label:'Tiempo activo parcial'}],
     matches:({metadata},value)=>value==='valid'||(value==='queued'&&(Number(metadata.queueMs)>0||Number(metadata.serverQueue)>0||Number(metadata.backendQueue)>0))||(value==='retried'&&Number(metadata.retries)>0)||(value==='partial'&&metadata.activeLowerBoundMs!==null)},
    {id:'haproxyPhase',label:'Fase medida',allLabel:'Todas las fases',options:HAPROXY_PHASES.map((value,i)=>({value,label:['Recepción TR','Cola Tw','Conexión Tc','Respuesta Tr','Tiempo activo Ta'][i]})),
      matches:({metadata},value)=>typeof metadata[value]==='number'&&Number(metadata[value])>=0},
    {id:'haproxyWindow',label:'Tramo hora de servidor',allLabel:'Todos los tramos',options:[],acceptsOption:value=>windowRange(value)!==null,
      matches:({metadata,timestamp},value)=>{const range=windowRange(value),time=timestamp?Date.parse(timestamp+'Z'):NaN;return !!range&&time>=range[0]&&time<range[1]&&Number(metadata.status)>=400;}},
    {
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
