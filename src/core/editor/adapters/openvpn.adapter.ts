import { openvpnParser, openvpnCategories, type OpenvpnCategory } from '../../logs/parsers/openvpn.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
export const openvpnLabels:Record<OpenvpnCategory,string>={connection:'Inicio de conexión',disconnect:'Salida de instancia',authSuccess:'Auth: éxito',authFailure:'Auth: fallo',authPending:'Auth: pendiente',tlsError:'Error TLS',daemonError:'Error del daemon',warning:'Aviso',other:'Diagnóstico'};
const fields={openvpnReason:'reason',openvpnUsername:'username',openvpnPeer:'peer',openvpnEndpoint:'endpoint'} as const;
const rankFilters:EditorFilterDefinition[]=Object.entries(fields).map(([id,key])=>({id,label:key,allLabel:'Todos',options:[],acceptsOption:v=>v.length>0&&v.length<=256&&![...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127),matches:({metadata},v)=>metadata[key]===v}));
export const openvpnEditorAdapter:EditorAdapter={
 format:openvpnParser.format,parser:openvpnParser,problems:[],classifyProblem:()=>null,
 syntax:[{pattern:/\b(?:AUTH_FAILED|TLS Error|VERIFY ERROR|WARNING)\b/gu,kind:'level'}],
 filters:[{id:'openvpnCategory',label:'Evento',allLabel:'Todos',options:openvpnCategories.map(value=>({value,label:openvpnLabels[value]})),matches:({metadata},v)=>metadata.category===v},...rankFilters],
 searchValues:({message,timestamp,metadata})=>[message,timestamp,...Object.values(metadata)],
 inspect:({message,timestamp,level,metadata})=>({badge:{label:level,kind:level==='ERROR'?'error':'info'},message,fields:[{id:'timestamp',label:metadata.explicitZone?'Hora UTC':'Hora del registro (sin zona)',value:timestamp},...Object.values(fields).map(id=>({id,label:id,value:metadata[id]}))],actions:[]})
};