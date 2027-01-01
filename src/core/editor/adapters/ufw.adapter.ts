import { ufwParser } from '../../logs/parsers/ufw.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
const labels={block:'Bloqueados',allow:'Permitidos',audit:'Auditoría (sin decisión)'};
const rankedFields=[['ufwProtocol','Protocolo','protocol'],['ufwPort','Puerto destino','destinationPort'],['ufwIn','Interfaz entrada','inInterface'],['ufwOut','Interfaz salida','outInterface'],['ufwSrc','IP origen','source'],['ufwDst','IP destino','destination']] as const;
const exact=(id:string,label:string,field:string):EditorFilterDefinition=>({id,label,allLabel:'Todos',options:[],acceptsText:v=>v.length>0&&v.length<=128&&/^[!-~]+$/u.test(v),matches:(entry,value)=>String(entry.metadata[field]??'')===value});
const fields=[['nativeAction','Prefijo UFW'],['sourceTime','Fecha original'],['host','Host'],['ipVersion','Versión IP'],['inInterface','Interfaz entrada'],['outInterface','Interfaz salida'],['protocol','Protocolo'],['source','IP origen'],['destination','IP destino'],['sourcePort','Puerto origen'],['destinationPort','Puerto destino'],['length','Longitud IP declarada'],['mac','Datos MAC registrados'],['icmpType','Tipo ICMP'],['icmpCode','Código ICMP']] as const;
export const ufwEditorAdapter:EditorAdapter={
 format:ufwParser.format,parser:ufwParser,problems:[],classifyProblem:()=>null,
 filters:[{id:'ufwAction',label:'Registro UFW',allLabel:'Todos',options:[{value:'valid',label:'Registros válidos'},...Object.entries(labels).map(([value,label])=>({value,label})),{value:'invalid',label:'Líneas sin interpretar'}],matches:(entry,value)=>value==='valid'||entry.metadata.action===value},
  ...rankedFields.map(([id,label,field])=>exact(id,label,field))],
 syntax:[{pattern:/\[UFW (?:BLOCK|LIMIT BLOCK)\]/gu,kind:'level-warn'},{pattern:/\[UFW (?:ALLOW|AUDIT(?: INVALID)?)\]/gu,kind:'level-info'},{pattern:/\b(?:SRC|DST|SPT|DPT|PROTO|IN|OUT)=/gu,kind:'date'}],
 searchValues:entry=>[entry.raw,entry.message,...Object.values(entry.metadata)],
 inspect(entry){return {badge:{label:labels[entry.level as keyof typeof labels],kind:entry.level==='block'?'level-warn':'level-info'},message:entry.message,
 fields:[...fields.map(([id,label])=>({id,label,value:entry.metadata[id]})),{id:'timestamp',label:'Fecha UTC explícita',value:entry.timestamp}],
 actions:rankedFields.filter(([, ,field])=>entry.metadata[field]!==null).map(([id,label,field])=>({id:'jump-'+id,label:'Ver '+label,filters:{[id]:String(entry.metadata[field])}}))};}
};
