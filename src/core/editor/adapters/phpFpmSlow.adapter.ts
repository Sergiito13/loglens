import { phpFpmSlowParser } from '../../logs/parsers/phpFpmSlow.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
import { acceptsFpmKey, acceptsFpmWindow, fpmFrameKey, fpmSignatureKey, matchesFpmWindow } from '../../logs/analysis/phpFpmSlowDiagnostics';

function exact(id: string, label: string, key: string, maxLength: number): EditorFilterDefinition {
  return {
    id, label, allLabel: 'Sin filtro', options: [],
    acceptsText: (value) => value.length <= maxLength && value.trim().length > 0 && !/[\n\r]/.test(value),
    matches: (entry, value) => entry.metadata[key] === value,
  };
}

export const phpFpmSlowEditorAdapter: EditorAdapter = {
  format: phpFpmSlowParser.format,
  parser: phpFpmSlowParser,
  problems: [],
  filters: [
    {id:'fpmRecord',label:'Registro FPM',allLabel:'Todos los registros',
      options:[{value:'valid',label:'Trazas válidas'},{value:'frames',label:'Con marcos'},{value:'no-frames',label:'Sin marcos'},{value:'partial-failure',label:'Volcado fallido con marcos'}],
      matches:(entry,value)=>value==='valid'||(value==='frames'&&Number(entry.metadata.frames)>0)||
        (value==='no-frames'&&Number(entry.metadata.frames)===0)||(value==='partial-failure'&&entry.metadata.dumpFailed===true&&Number(entry.metadata.frames)>0)},
    {id:'fpmWindow',label:'Intervalo local',allLabel:'Todo el intervalo',options:[],acceptsOption:acceptsFpmWindow,matches:matchesFpmWindow},
    {id:'fpmFrame',label:'Primer marco exacto',allLabel:'Todos los marcos',options:[],acceptsOption:value=>acceptsFpmKey(value,false),
      matches:(entry,value)=>fpmFrameKey(entry)===value},
    {id:'fpmSignature',label:'Script y marco',allLabel:'Todas las firmas',options:[],acceptsOption:value=>acceptsFpmKey(value,true),
      matches:(entry,value)=>fpmSignatureKey(entry)===value},
    exact('fpmPool', 'Pool', 'pool', 128),
    exact('fpmScript', 'Script', 'script', 512),
    exact('fpmFunction', 'Primera función', 'topFunction', 512),
    exact('fpmFile', 'Primer archivo', 'topFile', 512),
    { id: 'fpmDump', label: 'Volcado', allLabel: 'Todos los volcados', options: [{ value: 'failed', label: 'Solo fallidos' }],
      matches: (entry) => entry.metadata.dumpFailed === true },
  ],
  syntax: [
    { pattern: /^\[\d{2}-[A-Z][a-z]{2}-\d{4} \d{2}:\d{2}:\d{2}(?:\.\d{6})?\]/g, kind: 'date' },
    { pattern: /\[pool [^\]\r\n]{1,128}\]/g, kind: 'level-warn' },
    { pattern: /^script_filename = /g, kind: 'level-info' },
    { pattern: /^\+\+\+ dump failed$/g, kind: 'level-error' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      badge: { label: 'Traza lenta', kind: 'level-warn' },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Hora del servidor (sin zona)', value: entry.timestamp },
        { id: 'pool', label: 'Pool', value: entry.metadata.pool },
        { id: 'pid', label: 'Proceso (PID)', value: entry.metadata.pid },
      ],
      actions: [],
    };
  },
};
