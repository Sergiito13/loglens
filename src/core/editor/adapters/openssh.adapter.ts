import { opensshParser } from '../../logs/parsers/openssh.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
const labels={accepted:'Aceptado',failed:'Fallido',invalid:'Usuario inválido',closed:'Conexión cerrada',partial:'Parcial',postponed:'Pospuesto'};
const rankedFields=[['sshMethod','Método','method'],['sshSource','IP origen','source'],['sshPort','Puerto origen','sourcePort'],['sshUser','Usuario','user'],['sshHost','Host','host']] as const;
const exact=(id:string,label:string,field:string):EditorFilterDefinition=>({id,label,allLabel:'Todos',options:[],acceptsText:v=>v.length>0&&v.length<=255&&/^[^\s]+$/u.test(v),matches:(entry,value)=>String(entry.metadata[field]??'')===value});
const fields=[['event','Evento'],['method','Método'],['user','Usuario'],['source','IP origen'],['sourcePort','Puerto origen'],['ipVersion','Versión IP'],['invalidUser','Marcador usuario inválido'],['preauth','Marcador preauth'],['sourceTime','Fecha original'],['host','Host'],['daemon','Servicio'],['pid','PID']] as const;
export const opensshEditorAdapter:EditorAdapter={
 format:opensshParser.format,parser:opensshParser,problems:[],classifyProblem:()=>null,
 filters:[{id:'sshEvent',label:'Evento SSH',allLabel:'Todos',options:[{value:'valid',label:'Registros válidos'},...Object.entries(labels).map(([value,label])=>({value,label})),{value:'invalid-line',label:'Líneas sin interpretar'}],matches:(entry,value)=>value==='valid'||entry.metadata.event===value},
 {id:'sshPreauth',label:'Marcador preauth',allLabel:'Todos',options:[{value:'yes',label:'Presente'},{value:'no',label:'Ausente'}],matches:(entry,value)=>Boolean(entry.metadata.preauth)===(value==='yes')},
 ...rankedFields.map(([id,label,field])=>exact(id,label,field))],
 syntax:[{pattern:/\b(?:Failed|Invalid user)\b/gu,kind:'level-warn'},{pattern:/\b(?:Accepted|Partial|Postponed|Connection closed by)\b/gu,kind:'level-info'},{pattern:/\[preauth\]/gu,kind:'date'}],
 searchValues:entry=>[entry.raw,entry.message,...Object.values(entry.metadata)],
 inspect(entry){return {badge:{label:labels[entry.level as keyof typeof labels],kind:entry.level==='failed'||entry.level==='invalid'?'level-warn':'level-info'},message:entry.message,
 fields:[...fields.map(([id,label])=>({id,label,value:entry.metadata[id]})),{id:'timestamp',label:'Fecha UTC explícita',value:entry.timestamp}],
 actions:rankedFields.filter(([, ,field])=>entry.metadata[field]!==null).map(([id,label,field])=>({id:'jump-'+id,label:'Ver '+label,filters:{[id]:String(entry.metadata[field])}}))};}
};