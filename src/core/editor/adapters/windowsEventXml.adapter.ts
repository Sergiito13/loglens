import { windowsEventIdentity } from '../../logs/analysis/windowsEventXmlSummary';
import { windowsEventXmlParser } from '../../logs/parsers/windowsEventXml.parser';
import type { EditorAdapter } from './types';

function windowRange(value: string) {
  if (!/^-?\d{1,16}:-?\d{1,16}$/u.test(value)) return null;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>start?[start,end] as const:null;
}

/** Physical XML lines are the source of truth. Only complete single-line records can be inspected. */
export const windowsEventXmlEditorAdapter: EditorAdapter = {
  format: windowsEventXmlParser.format,
  parser: windowsEventXmlParser,
  problems: [],
  filters: [
    {id:'winLevel',label:'Nivel',allLabel:'Todos los niveles',options:['valid','incident','errors','CRITICAL','ERROR','WARNING','INFORMATION','VERBOSE','LOG_ALWAYS','CUSTOM','UNKNOWN'].map(value=>({value,label:value==='valid'?'Eventos válidos':value==='incident'?'Errores y avisos':value==='errors'?'Críticos y errores':value})),
      matches:(entry,value)=>value==='valid'||(value==='incident'&&['CRITICAL','ERROR','WARNING'].includes(entry.level))||(value==='errors'&&['CRITICAL','ERROR'].includes(entry.level))||entry.level===value},
    ...(['provider','channel','computer'] as const).map(field=>({id:'win-'+field,label:field==='provider'?'Proveedor':field==='channel'?'Canal':'Equipo',allLabel:'Todos',options:[],acceptsOption:(v:string)=>v.length>0&&v.length<=256,
      matches:(entry:import('../../logs/parsers/types').LogEntry,value:string)=>entry.metadata[field]===value})),
    {id:'winEvent',label:'Proveedor / Event ID',allLabel:'Todos los identificadores',options:[],acceptsOption:v=>v.length>0&&v.length<=266,
      matches:(entry,value)=>windowsEventIdentity(entry)===value},
    {id:'winWindow',label:'Tramo UTC',allLabel:'Todos los tramos',options:[],acceptsOption:v=>windowRange(v)!==null,
      matches:(entry,value)=>{const range=windowRange(value),time=entry.timestamp?Date.parse(entry.timestamp):NaN;return !!range&&time>=range[0]&&time<range[1]&&['CRITICAL','ERROR','WARNING'].includes(entry.level);}},
  ],
  syntax: [
    { pattern: /<\/?[\w:.-]+/g, kind: 'level-info' },
    { pattern: /\b[\w:.-]+(?=\s*=)/g, kind: 'level-warn' },
    { pattern: /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, kind: 'date' },
    { pattern: /<Level>[12]<\/Level>/g, kind: 'level-error' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return { badge: { label: entry.level, kind: entry.level === 'CRITICAL' || entry.level === 'ERROR' ? 'level-error' : entry.level === 'WARNING' ? 'level-warn' : 'level-info' },
      message: entry.message, fields: [
        { id: 'provider', label: 'Proveedor', value: entry.metadata.provider },
        { id: 'eventId', label: 'Event ID', value: entry.metadata.eventId },
        { id: 'levelNumber', label: 'Nivel original', value: entry.metadata.levelNumber },
        { id: 'channel', label: 'Canal', value: entry.metadata.channel },
        { id: 'computer', label: 'Equipo', value: entry.metadata.computer },
        { id: 'recordId', label: 'Record ID', value: entry.metadata.recordId },
        { id: 'time', label: 'Fecha UTC', value: entry.timestamp },
      ], actions: [] };
  },
};
