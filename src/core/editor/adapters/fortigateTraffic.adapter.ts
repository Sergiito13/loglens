import { fortigateTrafficParser,FORTIGATE_CATEGORIES,type FortigateCategory } from '../../logs/parsers/fortigateTraffic.parser';
import {FT_COUNTERS,FT_RANK_KEYS} from '../../logs/analysis/fortigateTrafficSummary';
import type {EditorAdapter,EditorFilterDefinition,EditorFilterValues} from './types';
export const ftLabels:Record<FortigateCategory,string>={allowed:'Permitido',denied:'Denegado',started:'Inicio',terminated:'Terminada por RST',failed:'Conexión fallida',unknown:'Otra / sin acción'};
export const ftRankLabels={action:'Acción nativa',policy:'Política / VDOM',service:'Servicio',source:'IP origen',destination:'IP destino',srcintf:'Interfaz origen',dstintf:'Interfaz destino',protocol:'Protocolo'};
const ranks:EditorFilterDefinition[]=FT_RANK_KEYS.map(key=>({id:'ft-'+key,label:ftRankLabels[key],allLabel:'Todos',options:[],acceptsOption:v=>v.length>0&&v.length<=800&&![...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127),matches:({metadata},v)=>metadata[key]===v}));
const choices=[{value:'all',label:'Registros válidos'},{value:'bytes',label:'Con bytes registrados'},{value:'utm',label:'Bloqueo UTM explícito'},{value:'invalid',label:'Líneas sin interpretar'},...FT_COUNTERS.map(value=>({value,label:value}))];
export const fortigateTrafficEditorAdapter:EditorAdapter={
 format:fortigateTrafficParser.format,parser:fortigateTrafficParser,problems:[],classifyProblem:()=>null,
 syntax:[{pattern:/\b(?:date|time|eventtime)=[^\s]+/gu,kind:'date'},{pattern:/\baction="?(?:deny|close|accept|timeout|start|server-rst|client-rst)"?/gu,kind:'level'}],
 filters:[{id:'ftRecord',label:'Registro',allLabel:'Todos',options:choices,matches:({metadata:m},v)=>v==='all'||(v==='bytes'?(typeof m.sentBytes==='string'||typeof m.receivedBytes==='string'):v==='utm'?m.utmAction==='block':FT_COUNTERS.includes(v as typeof FT_COUNTERS[number])&&typeof m[v]==='string')},
 {id:'ftCategory',label:'Resultado',allLabel:'Todos',options:FORTIGATE_CATEGORIES.map(value=>({value,label:ftLabels[value]})),matches:({metadata},v)=>metadata.category===v},...ranks],
 searchValues:({raw,message,metadata,timestamp})=>[raw,message,timestamp,...Object.values(metadata)],
 inspect:({message,metadata:m,timestamp})=>({badge:{label:String(m.action??'Sin acción'),kind:'info'},message,fields:[{id:'timestamp',label:'Hora (UTC si explícita)',value:timestamp},...Object.keys(m).map(id=>({id,label:id,value:m[id]}))],actions:[...(typeof m.policy==='string'?[{id:'policy',label:'Ver misma política',filters:{'ft-policy':m.policy} as EditorFilterValues}]:[]),...(typeof m.source==='string'?[{id:'source',label:'Ver mismo origen',filters:{'ft-source':m.source} as EditorFilterValues}]:[])]})
};