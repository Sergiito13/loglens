import { pfsenseFilterlogParser } from '../../logs/parsers/pfsenseFilterlog.parser';
import { firewallActions } from '../../logs/analysis/pfsenseFilterlogSummary';
import type { EditorAdapter, EditorFilterDefinition, EditorInspection } from './types';

const exact=(id:string,label:string,field:string):EditorFilterDefinition=>({
  id,label,allLabel:'Todos',options:[],acceptsText:v=>v.length>0&&v.length<=128&&/^[!-~]+$/u.test(v),
  matches:(entry,value)=>String(entry.metadata[field]??'')===value,
});
const choice=(id:string,label:string,values:Record<string,string>,matches:EditorFilterDefinition['matches']):EditorFilterDefinition=>({
  id,label,allLabel:'Todos',options:Object.entries(values).map(([value,label])=>({value,label})),matches,
});
const windowRange=(value:string)=>{
  if(!/^-?\d{1,15}:-?\d{1,15}$/u.test(value))return null;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<end?[start,end] as const:null;
};
export const firewallActionLabels={pass:'Permitidos',block:'Bloqueados',reject:'Rechazados',unknown:'Acción desconocida'};
export const pfsenseFilterlogEditorAdapter:EditorAdapter={
  format:pfsenseFilterlogParser.format, parser:pfsenseFilterlogParser, problems:[],
  filters:[
    choice('pfAction','Decisión',{valid:'Registros válidos',...firewallActionLabels,invalid:'Líneas sin interpretar'},(entry,value)=>value==='valid'||entry.metadata.action===value),
    choice('pfVersion','Versión IP',{'4':'IPv4','6':'IPv6'},(entry,value)=>String(entry.metadata.ipVersion)===value),
    exact('pfTracker','Tracker de regla','tracker'),exact('pfInterface','Interfaz','iface'),exact('pfDirection','Dirección','direction'),
    exact('pfProtocol','Protocolo','protocol'),exact('pfSource','IP origen','source'),exact('pfDestination','IP destino','destination'),
    exact('pfPort','Puerto destino','destinationPort'),exact('pfReason','Motivo','reason'),
    {id:'pfWindow',label:'Tramo UTC',allLabel:'Todos',options:[],acceptsOption:v=>windowRange(v)!==null,
      matches:(entry,value)=>{const range=windowRange(value),time=Date.parse(entry.timestamp??'');return Boolean(range&&time>=range[0]&&time<range[1]);}},
  ],
  syntax:[{pattern:/\b(?:block|reject)\b/g,kind:'level-warn'},{pattern:/\bpass\b/g,kind:'level-info'},
    {pattern:/\b\d{1,3}(?:\.\d{1,3}){3}\b/g,kind:'level-info'}],
  classifyProblem:()=>null,
  searchValues:entry=>[entry.raw,entry.message,...Object.values(entry.metadata)],
  inspect(entry):EditorInspection{
    const m=entry.metadata;
    return {
      badge:{label:firewallActions.includes(entry.level as typeof firewallActions[number])?firewallActionLabels[entry.level as keyof typeof firewallActionLabels]:entry.level,
        kind:entry.level==='block'||entry.level==='reject'?'level-warn':'level-info'},
      message:entry.message,
      fields:[
        {id:'pfAction',label:'Decisión original',value:m.nativeAction},
        {id:'pfTime',label:'Fecha original',value:m.sourceTime},{id:'pfUtc',label:'Fecha UTC',value:entry.timestamp},
        {id:'pfRule',label:'Regla',value:m.rule},{id:'pfTracker',label:'Tracker',value:m.tracker},
        {id:'pfAnchor',label:'Anchor',value:m.anchor},{id:'pfInterface',label:'Interfaz',value:m.iface},
        {id:'pfDirection',label:'Dirección',value:m.direction},{id:'pfReason',label:'Motivo',value:m.reason},
        {id:'pfVersion',label:'Versión IP',value:m.ipVersion},{id:'pfProtocol',label:'Protocolo',value:m.protocol},
        {id:'pfSource',label:'IP origen',value:m.source},{id:'pfDestination',label:'IP destino',value:m.destination},
        {id:'pfSrcPort',label:'Puerto origen',value:m.sourcePort},{id:'pfDstPort',label:'Puerto destino',value:m.destinationPort},
        {id:'pfLength',label:'Longitud declarada',value:m.length},{id:'pfPayload',label:'Longitud carga',value:m.payloadLength},
        {id:'pfFlags',label:'Banderas TCP',value:m.tcpFlags},{id:'pfIcmp',label:'Tipo ICMP',value:m.icmpType},
      ],
      actions:[{id:'pf-track',label:'Ver esta regla',filters:{pfTracker:String(m.tracker)}},
        {id:'pf-source',label:'Ver este origen',filters:{pfSource:String(m.source)}},
        {id:'pf-destination',label:'Ver este destino',filters:{pfDestination:String(m.destination)}}],
    };
  },
};
