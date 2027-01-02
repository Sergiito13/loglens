import { postfixParser, POSTFIX_CATEGORIES, type PostfixCategory } from '../../logs/parsers/postfix.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
const rankedFields=[['postfixProcess','Proceso Postfix','postfixProcess'],['postfixQueue','Queue ID','queueId'],['postfixDsn','DSN','dsn'],['postfixHost','Host','host']] as const;
const exact=(id:string,label:string,field:string):EditorFilterDefinition=>({id,label,allLabel:'Todos',options:[],acceptsText:v=>v.length>0&&v.length<=255&&/^[!-~]+$/u.test(v),matches:(entry,value)=>String(entry.metadata[field]??'')===value});
const fields=[['category','Categoría observada'],['sourceTime','Fecha original'],['host','Host'],['postfixProcess','Proceso Postfix'],['procId','PID'],['queueId','Queue ID'],['noQueue','NOQUEUE'],['deliveryStatus','Estado de entrega explícito'],['queueStatus','Estado de cola explícito'],['dsn','DSN'],['delay','Retraso declarado (s)'],['relay','Relay']] as const;
export const postfixEditorAdapter:EditorAdapter={
 format:postfixParser.format,parser:postfixParser,problems:[],classifyProblem:()=>null,
 filters:[{id:'postfixCategory',label:'Registro Postfix',allLabel:'Todos',options:[{value:'valid',label:'Registros válidos'},...Object.entries(POSTFIX_CATEGORIES).map(([value,label])=>({value,label})),{value:'invalid',label:'Líneas sin interpretar'}],matches:(entry,value)=>value==='valid'||entry.metadata.category===value},
  ...rankedFields.map(([id,label,field])=>exact(id,label,field))],
 syntax:[{pattern:/\b(?:status=(?:sent|deferred|bounced|expired|force-expired)|NOQUEUE|reject_warning:|reject:)\b/gu,kind:'level-info'},{pattern:/\b(?:fatal|panic|error|warning):/gu,kind:'level-warn'}],
 searchValues:entry=>[entry.raw,entry.message,...Object.values(entry.metadata)],
 inspect(entry){const category=entry.metadata.category as PostfixCategory;
  return {badge:{label:POSTFIX_CATEGORIES[category],kind:category==='error'?'level-error':category==='warning'||category==='rejected'||category==='deferred'?'level-warn':'level-info'},message:entry.message,
  fields:[...fields.map(([id,label])=>({id,label,value:entry.metadata[id]})),{id:'timestamp',label:'Fecha UTC explícita',value:entry.timestamp},{id:'level',label:'Nivel explícito',value:entry.level}],
  actions:rankedFields.filter(([, ,field])=>entry.metadata[field]!==null).map(([id,label,field])=>({id:'jump-'+id,label:'Ver '+label,filters:{[id]:String(entry.metadata[field])}}))};}
};
