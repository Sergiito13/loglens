import {windowsFirewallParser,windowsFirewallActions} from '../../logs/parsers/windowsFirewall.parser';
import type {EditorAdapter,EditorFilterDefinition} from './types';
export const wfRankFilters={wfProtocol:'protocol',wfDirection:'direction',wfSource:'source',wfDestination:'destination',wfPort:'destinationPort'} as const;
const labels={wfProtocol:'Protocolo',wfDirection:'Dirección registrada',wfSource:'IP de origen',wfDestination:'IP de destino',wfPort:'Puerto de destino'};
export const wfActionLabels={allow:'ALLOW (permitido)',drop:'DROP (descartado)',unknown:'Acción desconocida'};
const filters:EditorFilterDefinition[]=Object.entries(wfRankFilters).map(([id,key])=>({id,label:labels[id as keyof typeof labels],allLabel:'Todos',options:[],acceptsOption:v=>/^[a-z0-9.:%_-]{1,128}$/iu.test(v),matches:({metadata},value)=>metadata[key]!==null&&String(metadata[key])===value}));
export const windowsFirewallEditorAdapter:EditorAdapter={format:windowsFirewallParser.format,parser:windowsFirewallParser,problems:[],classifyProblem:()=>null,
  syntax:[{pattern:/^#[^\r\n]*/gu,kind:'date'},{pattern:/\b(?:ALLOW|DROP)\b/gu,kind:'level'}],
  filters:[{id:'wfAction',label:'Decisión',allLabel:'Todas',options:windowsFirewallActions.map(value=>({value,label:wfActionLabels[value]})),matches:({metadata},v)=>metadata.category===v},...filters],
  searchValues:({message,timestamp,metadata})=>[message,timestamp,...Object.values(metadata)],
  inspect:({message,timestamp,metadata:m})=>({badge:{label:String(m.action),kind:'info'},message,fields:[{id:'timestamp',label:'Fecha registrada (zona de origen)',value:timestamp},
    ...([['timezone','Formato horario'],['action','Acción'],['protocol','Protocolo'],['source','IP origen'],['sourcePort','Puerto origen'],['destination','IP destino'],['destinationPort','Puerto destino'],['size','Campo size (bytes)'],['path','Path registrado'],['pid','PID'],['tcpFlags','Flags TCP'],['tcpSyn','SYN'],['tcpAck','ACK'],['tcpWindow','Ventana TCP'],['icmpType','Tipo ICMP'],['icmpCode','Código ICMP']] as const).map(([id,label])=>({id,label,value:m[id]}))],actions:[]})};
