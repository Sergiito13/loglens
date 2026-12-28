import { cloudTrailParser } from '../../logs/parsers/cloudTrail.parser';
import { cloudTrailOutcome, explicitFlag } from '../../logs/analysis/cloudTrailDiagnostics';
import type { EditorAdapter, EditorFilterDefinition } from './types';

const exact = (id: string, label: string, field: string): EditorFilterDefinition => ({
  id,label,allLabel:'Todos',options:[],acceptsText:value=>value.length>0&&value.length<=512,
  matches:(entry,value)=>String(entry.metadata[field]??'')===value,
});
const choice = (id:string,label:string,values:Record<string,string>, matches:EditorFilterDefinition['matches']):EditorFilterDefinition=>({
  id,label,allLabel:'Todos',options:Object.entries(values).map(([value,label])=>({value,label})),matches,
});
const flags = { true:'true', false:'false', unknown:'No consta' };

/** The editor displays original physical lines, not synthetic per-record lines. */
export const cloudTrailEditorAdapter: EditorAdapter = {
  format: cloudTrailParser.format, parser: cloudTrailParser, problems: [],
  filters:[
    choice('ctOutcome','Resultado CloudTrail',{valid:'Registros válidos',error:'Con errorCode',denied:'Denegación explícita','other-error':'Otro error','without-error':'Sin código'},(entry,value)=>value==='valid'||(value==='error'?cloudTrailOutcome(entry)!=='without-error':cloudTrailOutcome(entry)===value)),
    exact('ctService','Servicio CloudTrail','eventSource'),
    {id:'ctAction',label:'Servicio / operación',allLabel:'Todas',options:[],acceptsText:value=>value.length>0&&value.length<=520,matches:(entry,value)=>entry.metadata.eventSource+' / '+entry.metadata.action===value},
    exact('ctIdentity','Tipo de identidad','identityType'),
    exact('ctRegion','Región CloudTrail','region'),
    exact('ctCode','Código de error','errorCode'),
    exact('ctEventType','Tipo de evento','eventType'),
    exact('ctCategory','Categoría de evento','eventCategory'),
    choice('ctReadOnly','readOnly registrado',flags,(entry,value)=>explicitFlag(entry.metadata.readOnly)===value),
    choice('ctManagement','managementEvent registrado',flags,(entry,value)=>explicitFlag(entry.metadata.managementEvent)===value),
    choice('ctEvidence','Campos de identidad',{both:'ARN y principalId',arn:'Solo ARN',principal:'Solo principalId',neither:'Ninguno de los dos'},(entry,value)=>entry.metadata.identityEvidence===value),
    {id:'ctRecord',label:'Número de registro original',allLabel:'Todos',options:[],acceptsText:value=>/^\d{1,6}$/.test(value)&&Number(value)>0&&Number(value)<=100000,matches:(entry,value)=>entry.metadata.recordNumber===Number(value)},
    {id:'ctWindow',label:'Intervalo UTC CloudTrail',allLabel:'Todos',options:[],acceptsOption:value=>{if(!/^-?\d{1,15}:-?\d{1,15}$/.test(value))return false;const [start,end]=value.split(':').map(Number);return start<end;},matches:(entry,value)=>{const [start,end]=value.split(':').map(Number),time=Date.parse(entry.timestamp??'');return time>=start&&time<end;}},
    choice('ctDuplicate','ID repetido',{repeated:'Registros con ID repetido'},()=>true),
  ],
  searchValues:entry=>[entry.message,entry.metadata.identityType,entry.metadata.region,entry.metadata.eventType,entry.metadata.eventCategory],
  syntax: [{ pattern: /"[^"\\]+"(?=\s*:)/g, kind: 'level-info' }],
  classifyProblem: () => null,
  inspect(entry) {
    return { message: entry.message, fields: [], actions: [] };
  },
};
