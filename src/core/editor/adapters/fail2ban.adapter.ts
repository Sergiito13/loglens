import { fail2banParser, fail2banCategories, type Fail2banCategory } from '../../logs/parsers/fail2ban.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
export const fail2banLabels:Record<Fail2banCategory,string>={found:'Found · coincidencia',ban:'Ban',unban:'Unban',restore:'Restore Ban',reban:'Reban',repeal:'Repeal Ban',other:'Otros registros'};
const fields={fail2banJail:'jail',fail2banSubject:'subject',fail2banModule:'module'} as const;
const labels={jail:'Jail',subject:'Identificador registrado',module:'Módulo'};
const rankFilters:EditorFilterDefinition[]=Object.entries(fields).map(([id,key])=>({id,label:labels[key],allLabel:'Todos',options:[],acceptsOption:v=>v.length>0&&v.length<=256&&![...v].some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127),matches:({metadata},v)=>metadata[key]===v}));
export const fail2banEditorAdapter:EditorAdapter={
 format:fail2banParser.format,parser:fail2banParser,problems:[],classifyProblem:()=>null,
 syntax:[{pattern:/\b(?:Found|Ban|Unban|Reban|NOTICE|INFO|WARNING|ERROR|CRITICAL)\b/gu,kind:'level'}],
 filters:[{id:'fail2banCategory',label:'Evento',allLabel:'Todos',options:fail2banCategories.map(value=>({value,label:fail2banLabels[value]})),matches:({metadata},v)=>metadata.category===v},...rankFilters],
 searchValues:({message,timestamp,metadata})=>[message,timestamp,...Object.values(metadata)],
 inspect:({message,timestamp,level,metadata})=>({badge:{label:level,kind:level==='ERROR'||level==='CRITICAL'?'error':'info'},message,fields:[{id:'timestamp',label:'Hora del registro (sin zona)',value:timestamp},{id:'category',label:'Evento',value:metadata.category},{id:'pid',label:'PID',value:metadata.pid},{id:'sourceTime',label:'Hora original Found (sin zona)',value:metadata.sourceTime},...Object.values(fields).map(id=>({id,label:labels[id],value:metadata[id]}))],actions:[]})
};