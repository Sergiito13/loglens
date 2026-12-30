import { eveActionKey, eveExactText, eveFlowId, eveIp, eveSeverityKey, eveVerdictKey, EVE_TYPES, isEveAlert, suricataEveParser } from '../../logs/parsers/suricataEve.parser';
import type { LogEntry } from '../../logs/parsers/types';
import type { EditorAdapter, EditorFilterDefinition, EditorInspectorAction } from './types';

const options=(values:readonly string[])=>values.map(value=>({value,label:value==='unknown'?'No consta':value}));
const exactField=(id:string,label:string,field:string,acceptsOption=eveExactText,onlyAlerts=false):EditorFilterDefinition=>({
  id,label,allLabel:'Todos',options:[],acceptsText:acceptsOption,
  matches:(entry,value)=>(!onlyAlerts||isEveAlert(entry))&&entry.metadata[field]===value,
});
const severityOptions=options(['1','2','3','unknown']);
const priorityValue=(v:string)=>v==='unknown'||/^[1-9]\d{0,2}$/u.test(v)&&Number(v)<=255;
const windowValue=(v:string)=>{
  if(!/^-?\d{1,15}:-?\d{1,15}$/u.test(v))return false;
  const [start,end]=v.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>start;
};
const kind=(entry:LogEntry)=>isEveAlert(entry)?entry.metadata.severity===1?'level-error':'level-warn':'level-info';

export const suricataEveEditorAdapter:EditorAdapter={
  format:suricataEveParser.format,parser:suricataEveParser,problems:[],classifyProblem:()=>null,
  syntax:[
    {pattern:/(?<="timestamp"\s*:\s*")[^"\\]+(?=")/gu,kind:'date'},
    {pattern:/(?<="event_type"\s*:\s*")(?:alert)(?=")/gu,kind:'level-warn'},
    {pattern:/(?<="severity"\s*:\s*)\d+(?=\s*[,}])/gu,kind:([v])=>v==='1'?'level-error':'level-warn'},
    {pattern:/(?<="(?:src_ip|dest_ip)"\s*:\s*")[^"\\]+(?=")/gu,kind:'ip'},
  ],
  filters:[
    {id:'eveRecord',label:'Registro EVE',allLabel:'Todos',options:[
      {value:'valid',label:'Registros válidos'},{value:'alert',label:'Alertas'},{value:'other',label:'Sin alerta'},{value:'with-flow',label:'Con flow_id'}],
      matches:(e,v)=>v==='valid'||(v==='alert'?isEveAlert(e):v==='other'?!isEveAlert(e):typeof e.metadata.flowId==='string')},
    {id:'eveType',label:'Tipo EVE',allLabel:'Todos los tipos',options:options(EVE_TYPES),matches:(e,v)=>e.metadata.eventType===v},
    {id:'eveSeverity',label:'Prioridad EVE',allLabel:'Todas las prioridades',options:severityOptions,acceptsOption:priorityValue,matches:(e,v)=>isEveAlert(e)&&eveSeverityKey(e)===v},
    {id:'eveAction',label:'Acción de regla',allLabel:'Todas las acciones de regla',options:options(['allowed','blocked','unknown']),matches:(e,v)=>isEveAlert(e)&&eveActionKey(e)===v},
    {id:'eveVerdict',label:'Veredicto del paquete',allLabel:'Todos los veredictos',options:options(['alert','pass','drop','unknown']),matches:(e,v)=>isEveAlert(e)&&eveVerdictKey(e)===v},
    exactField('eveSignature','Firma','signature',eveExactText,true),
    exactField('eveCategory','Categoría','category',eveExactText,true),
    exactField('eveSource','IP origen','srcIp',eveIp),
    exactField('eveDestination','IP destino','destIp',eveIp),
    exactField('eveProtocol','Protocolo','protocol',v=>/^[A-Za-z0-9_-]{1,24}$/u.test(v)),
    {id:'eveFlowId',label:'flow_id',allLabel:'Todos los flujos',options:[],acceptsText:eveFlowId,matches:(e,v)=>e.metadata.flowId===v},
    {id:'eveWindow',label:'Tramo UTC',allLabel:'Todo el intervalo',options:[],acceptsOption:windowValue,
      matches:(e,v)=>{const [start,end]=v.split(':').map(Number);const t=Date.parse(e.timestamp??'');return t>=start&&t<end;}},
  ],
  searchValues:entry=>[entry.message,entry.timestamp,entry.level,...Object.values(entry.metadata),entry.raw],
  inspect(entry){
    const actions:EditorInspectorAction[]=[];
    for(const [field,filter,label,valid] of [['flowId','eveFlowId','Ver registros del flow_id',eveFlowId],
      ['srcIp','eveSource','Ver esta IP de origen',eveIp],['destIp','eveDestination','Ver esta IP de destino',eveIp],
      ['signature','eveSignature','Ver esta firma exacta',eveExactText]] as const) {
      const value=entry.metadata[field];
      if(typeof value==='string'&&valid(value))actions.push({id:filter,label,filters:{[filter]:value}});
    }
    const fields=[
      ['eventType','Tipo nativo'],['sourceTimestamp','Fecha original'],['flowId','Flow ID exacto'],
      ['srcIp','IP origen'],['srcPort','Puerto origen'],['destIp','IP destino'],['destPort','Puerto destino'],
      ['protocol','Protocolo de transporte'],['appProtocol','Protocolo aplicación'],['signature','Firma'],
      ['signatureId','ID de firma'],['gid','GID'],['category','Categoría'],['severity','Prioridad nativa (1 = mayor)'],
      ['action','Acción de regla (no equivale a veredicto final)'],['verdict','Veredicto del paquete'],
      ['flowState','Estado registrado'],['bytesToServer','Bytes hacia servidor'],['bytesToClient','Bytes hacia cliente'],
      ['packetsToServer','Paquetes hacia servidor'],['packetsToClient','Paquetes hacia cliente'],['anomaly','Anomalía registrada'],
    ].map(([id,label])=>({id,label,value:entry.metadata[id]}));
    return {badge:{label:entry.level,kind:kind(entry)},message:entry.message,fields:[{id:'timestamp',label:'Fecha UTC',value:entry.timestamp},...fields],actions};
  },
};
