import { isIncomplete, zeekConnParser, ZEEK_CATEGORIES, type ZeekCategory } from '../../logs/parsers/zeekConn.parser';
import type { EditorAdapter, EditorFilterDefinition, EditorFilterValues } from './types';

export const zeekCategoryLabels:Record<ZeekCategory,string>={
  complete:'Completa (SF)',noReply:'Sin respuesta (S0)',rejected:'Rechazada (REJ)',reset:'Reinicio / RST',
  partial:'Parcial / sin cierre observado',unknown:'Sin estado clasificable',
};
const rankFields={zeekState:'state',zeekProtocol:'protocol',zeekService:'service',zeekOrigin:'originHost',zeekResponder:'responder',zeekPort:'respPort'} as const;
const rankLabels:Record<keyof typeof rankFields,string>={zeekState:'Estado Zeek',zeekProtocol:'Protocolo',zeekService:'Servicio registrado',zeekOrigin:'IP de origen',zeekResponder:'Destino y puerto',zeekPort:'Puerto de destino'};
const rankFilters:EditorFilterDefinition[]=Object.entries(rankFields).map(([id,key])=>({
  id,label:rankLabels[id as keyof typeof rankFields],allLabel:'Todos',options:[],
  acceptsOption:value=>value.length>0&&value.length<=512&&![...value].some(char=>char.charCodeAt(0)<32||char.charCodeAt(0)===127),
  matches:({metadata},value)=>metadata[key]!==null && metadata[key]!==undefined && String(metadata[key])===value,
}));
const recordChoices=[
  {value:'all',label:'Conexiones válidas'},
  {value:'incomplete',label:'Incompletas o interrumpidas'},
  {value:'payload',label:'Con bytes de payload'},
  {value:'packets',label:'Con paquetes'},
  {value:'timed',label:'Con duración'},
  {value:'origBytes',label:'Bytes de origen registrados'},
  {value:'respBytes',label:'Bytes de respuesta registrados'},
  {value:'origPackets',label:'Paquetes de origen registrados'},
  {value:'respPackets',label:'Paquetes de respuesta registrados'},
  {value:'missedBytes',label:'Bytes perdidos registrados'},
] as const;
export const zeekConnEditorAdapter:EditorAdapter={
 format:zeekConnParser.format,parser:zeekConnParser,
 problems:[],classifyProblem:()=>null,
 syntax:[{pattern:/^#[^\r\n]*/gu,kind:'date'},{pattern:/\b(?:SF|S0|S1|S2|S3|REJ|RSTO|RSTR|RSTOS0|RSTRH|SH|SHR|OTH)\b/gu,kind:'level'}],
 filters:[
   {id:'zeekRecord',label:'Registro',allLabel:'Todos los registros',options:recordChoices,matches:({metadata:m},v)=>{
     if(v==='all')return true;
     if(v==='incomplete')return isIncomplete(m.category);
     if(v==='payload')return typeof m.origBytes==='number'||typeof m.respBytes==='number';
     if(v==='packets')return typeof m.origPackets==='number'||typeof m.respPackets==='number';
     if(v==='timed')return typeof m.duration==='number';
     return ['origBytes','respBytes','origPackets','respPackets','missedBytes'].includes(v)&&typeof m[v]==='number';
   }},
   {id:'zeekCategory',label:'Resultado observado',allLabel:'Todos los resultados',options:ZEEK_CATEGORIES.map(value=>({value,label:zeekCategoryLabels[value]})),matches:({metadata},v)=>metadata.category===v},
   ...rankFilters,
 ],
 searchValues:({message,metadata,timestamp})=>[message,timestamp,...Object.values(metadata)],
 inspect:({message,metadata:m,timestamp})=>({
   badge:{label:'Estado '+(m.state??'no disponible'),kind:'info'},
   message,
   fields:[
     {id:'timestamp',label:'Inicio UTC',value:timestamp},
     ...([
       ['uid','UID de Zeek'],['origin','Origen'],['responder','Respuesta'],['protocol','Protocolo'],
       ['service','Servicios confirmados'],['state','Estado Zeek'],['duration','Duración (s)'],
       ['origBytes','Payload origen (bytes)'],['respBytes','Payload respuesta (bytes)'],
       ['origPackets','Paquetes origen'],['respPackets','Paquetes respuesta'],['origIpBytes','IP origen (bytes)'],
       ['respIpBytes','IP respuesta (bytes)'],['missedBytes','Bytes perdidos'],['history','Historial'],
     ] as const).map(([id,label])=>({id,label,value:m[id]})),
   ],
   actions:[
     ...(typeof m.originHost==='string'?[{id:'origin',label:'Ver conexiones del mismo origen',filters:{zeekOrigin:m.originHost} as EditorFilterValues}]:[]),
     ...(typeof m.responder==='string'?[{id:'responder',label:'Ver conexiones del mismo destino',filters:{zeekResponder:m.responder} as EditorFilterValues}]:[]),
   ],
 }),
};
