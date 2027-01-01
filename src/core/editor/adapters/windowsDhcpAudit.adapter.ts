import { windowsDhcpAuditParser } from '../../logs/parsers/windowsDhcpAudit.parser';
import type { EditorAdapter, EditorFilterDefinition } from './types';
const fields=[['eventId','ID de auditoría'],['nativeEventId','ID original'],['sourceTime','Fecha original (zona no declarada)'],['ipAddress','Dirección IPv4 registrada'],['hostName','Nombre de host registrado'],['macAddress','MAC / identificador registrado'],['userName','Usuario'],['transactionId','TransactionID'],['qResult','QResult'],['probationtime','Probationtime'],['correlationId','CorrelationID'],['dhcid','Dhcid'],['vendorClassHex','VendorClass (Hex)'],['vendorClassAscii','VendorClass (ASCII)'],['userClassHex','UserClass (Hex)'],['userClassAscii','UserClass (ASCII)'],['relayAgentInformation','RelayAgentInformation'],['dnsRegError','DnsRegError']] as const;
const exact=(id:string,label:string):EditorFilterDefinition=>({id,label,allLabel:'Todos',options:[],acceptsText:v=>v.length>0&&v.length<=512&&!/[\r\n]/u.test(v)&&!v.includes(String.fromCharCode(0)),matches:(entry,value)=>String(entry.metadata[id]??'')===value});
export const windowsDhcpAuditEditorAdapter:EditorAdapter={
 format:windowsDhcpAuditParser.format,parser:windowsDhcpAuditParser,problems:[],classifyProblem:()=>null,
 filters:[{id:'dhcpRecord',label:'Registro',allLabel:'Todos',options:[{value:'valid',label:'Registros válidos'},{value:'invalid',label:'Líneas sin interpretar'}],matches:(_entry,value)=>value==='valid'},{id:'eventId',label:'ID de auditoría',allLabel:'Todos',options:[],acceptsText:v=>/^\d{1,2}$/u.test(v),matches:(entry,value)=>entry.metadata.eventId===String(Number(value))},exact('ipAddress','IPv4 registrada'),exact('hostName','Host registrado'),exact('macAddress','MAC / identificador registrado')],
 syntax:[{pattern:/^\d{1,2}(?=,)/gu,kind:'level-info'},{pattern:/\b\d{1,3}(?:\.\d{1,3}){3}\b/gu,kind:'date'}],
 searchValues:entry=>[entry.raw,entry.message,...Object.values(entry.metadata)],
 inspect(entry){return {badge:{label:'DHCP '+entry.metadata.eventId,kind:'level-info'},message:entry.message,
 fields:fields.map(([id,label])=>({id,label,value:entry.metadata[id]})),
 actions:fields.filter(([id])=>['eventId','ipAddress','hostName','macAddress'].includes(id)&&entry.metadata[id]).map(([id,label])=>({id:'dhcp-'+id,label:'Ver '+label,filters:{[id]:String(entry.metadata[id])}}))};}
};
