import { modsecurityParser,modsecRules,modsecSeverity,ruleId } from '../../logs/parsers/modsecurity.parser';
import { eveIp } from '../../logs/parsers/suricataEve.parser';
import type { EditorAdapter,EditorFilterDefinition } from './types';
const options=(values:string[])=>values.map(value=>({value,label:value==='unknown'?'No consta':value==='true'?'Sí':value==='false'?'No':value}));
const field=(id:string,label:string,key:string,validate:(v:string)=>boolean):EditorFilterDefinition=>({id,label,allLabel:'Todos',options:[],acceptsText:validate,matches:(e,v)=>String(e.metadata[key])===v});
export const modsecurityEditorAdapter:EditorAdapter={
 format:modsecurityParser.format,parser:modsecurityParser,problems:[],classifyProblem:()=>null,
 syntax:[{pattern:/(?<="time_stamp"\s*:\s*")[^"]+(?=")/gu,kind:'date'},{pattern:/(?<="(?:client_ip|host_ip)"\s*:\s*")[^"]+(?=")/gu,kind:'ip'}],
 filters:[
   {id:'modsecRecord',label:'Transacción',allLabel:'Todas',options:[{value:'valid',label:'Transacciones válidas'},{value:'messages',label:'Con mensajes de regla'},{value:'no-messages',label:'Sin mensajes de regla'},{value:'unknown',label:'Sección no disponible'}],matches:(e,v)=>v==='valid'||(v==='messages'?Number(e.metadata.messageCount)>0:v==='no-messages'?e.metadata.messageCount===0:e.metadata.messageCount===undefined)},
   {id:'modsecInterrupted',label:'Interrupción registrada',allLabel:'Todas',options:options(['true','false','unknown']),matches:(e,v)=>String(e.metadata.interrupted??'unknown')===v},
   {id:'modsecRule',label:'ID de regla',allLabel:'Todas',options:[],acceptsText:ruleId,matches:(e,v)=>modsecRules(e).includes(v)},
   {id:'modsecSeverity',label:'Severidad de regla (0 = mayor)',allLabel:'Todas',options:options(['0','1','2','3','4','5','6','7']),matches:(e,v)=>modsecSeverity(e).includes(v)},
   field('modsecSource','IP cliente','clientIp',eveIp),
   field('modsecMethod','Método HTTP','method',v=>/^(GET|HEAD|POST|PUT|DELETE|CONNECT|OPTIONS|TRACE|PATCH)$/u.test(v)),
   field('modsecStatus','Estado HTTP','status',v=>/^[1-5]\d\d$/u.test(v))
 ],
 searchValues:e=>[e.message,e.timestamp,...Object.values(e.metadata)],
 inspect(e){return {badge:{label:e.level,kind:'level-info'},message:e.message,fields:[{id:'date',label:'Fecha local del registro (zona no indicada)',value:e.timestamp},...[['uniqueId','ID de transacción'],['clientIp','IP cliente'],['clientPort','Puerto cliente'],['hostIp','IP servidor'],['hostPort','Puerto servidor'],['method','Método HTTP'],['status','Estado HTTP'],['interrupted','Interrupción explícita'],['messageCount','Mensajes válidos'],['ruleIds','IDs de regla'],['ruleSeverities','Severidades de regla (0 = mayor)']].map(([id,label])=>({id,label,value:e.metadata[id]}))],actions:[]};}
};
