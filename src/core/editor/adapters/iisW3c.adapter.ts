import { HTTP_STATUS_FAMILIES, httpStatusFamily } from '../../logs/analysis/httpAccessOverview';
import { iisW3cParser } from '../../logs/parsers/iisW3c.parser';
import type { EditorAdapter } from './types';

export const iisCodeKey = (status: number, substatus: number | null) => status + '.' + (substatus ?? 'missing');
export const iisCodeLabel = (status: number, substatus: number | null) => substatus === null ? String(status) : status + '.' + substatus;

function windowRange(value:string){
  if(!/^-?\d{1,16}:-?\d{1,16}$/u.test(value))return null;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>start?[start,end] as const:null;
}
function validRoute(value:string){
  if(value.length>12500)return false;
  try{const fields:unknown=JSON.parse(value);return Array.isArray(fields)&&fields.length===2&&fields.every(v=>typeof v==='string'&&v.length<=2048)&&JSON.stringify(fields)===value;}catch{return false;}
}

export const iisW3cEditorAdapter: EditorAdapter = {
  format: iisW3cParser.format,
  parser: iisW3cParser,
  problems: [],
  syntax: [{ pattern: /^#[^\r\n]*/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [
    {id:'iisRecord',label:'Registro IIS',allLabel:'Todos los registros',options:[{value:'valid',label:'Peticiones válidas'},{value:'timed',label:'Con duración'},{value:'missingStatus',label:'Sin estado HTTP'}],
      matches:({metadata},value)=>value==='valid'||(value==='timed'&&typeof metadata.durationMs==='number')||(value==='missingStatus'&&typeof metadata.status!=='number')},
    {id:'iisWin32',label:'Estado Win32',allLabel:'Todos los estados Win32',options:[],acceptsOption:v=>/^[1-9]\d{0,9}$/u.test(v)&&Number(v)<=0xffffffff,
      matches:({metadata},value)=>metadata.win32Status===Number(value)},
    {id:'iisRoute',label:'Método y ruta',allLabel:'Todas las rutas',options:[],acceptsOption:validRoute,
      matches:({metadata},value)=>typeof metadata.durationMs==='number'&&JSON.stringify([metadata.method,metadata.path])===value},
    {id:'iisWindow',label:'Tramo de respuestas UTC',allLabel:'Todos los tramos',options:[],acceptsOption:v=>windowRange(v)!==null,
      matches:({metadata,timestamp},value)=>{const range=windowRange(value),time=timestamp?Date.parse(timestamp):NaN;return !!range&&time>=range[0]&&time<range[1]&&typeof metadata.status==='number'&&metadata.status>=400&&metadata.status<=599;}},
    { id: 'status', label: 'Estado HTTP', allLabel: 'Estados: todos',
      options: HTTP_STATUS_FAMILIES.map(value => ({ value, label: value })),
      matches: ({ metadata }, value) => typeof metadata.status === 'number' && httpStatusFamily(metadata.status) === value },
    { id: 'iisCode', label: 'Código IIS', allLabel: 'Códigos IIS: todos', options: [],
      acceptsOption: value => /^[45]\d{2}\.(?:missing|0|[1-9]\d{0,2})$/u.test(value),
      matches: ({ metadata }, value) => typeof metadata.status === 'number' &&
        iisCodeKey(metadata.status, typeof metadata.substatus === 'number' ? metadata.substatus : null) === value },
  ],
  searchValues: ({ message, metadata }) => [message, typeof metadata.status === 'number' ?
    iisCodeLabel(metadata.status, typeof metadata.substatus === 'number' ? metadata.substatus : null) : null, metadata.win32Status],
  inspect({ message, metadata, timestamp }) {
    const { status, substatus, win32Status, method, path, durationMs, bytesSent } = metadata;
    return {
      badge: typeof status === 'number'
        ? { label: 'HTTP ' + iisCodeLabel(status, typeof substatus === 'number' ? substatus : null), kind: 'http-' + httpStatusFamily(status) }
        : undefined,
      message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: timestamp },
        { id: 'method', label: 'Método', value: method },
        { id: 'path', label: 'Ruta', value: path },
        { id: 'status', label: 'Estado HTTP', value: status },
        { id: 'substatus', label: 'Subestado IIS', value: substatus },
        { id: 'win32Status', label: 'Estado Win32', value: win32Status },
        { id: 'durationMs', label: 'Tiempo de IIS (ms)', value: durationMs },
        { id: 'bytesSent', label: 'Bytes enviados', value: bytesSent },
      ],
      actions: [],
    };
  },
};
