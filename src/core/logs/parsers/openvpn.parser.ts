import type { LogEntry, LogParser } from './types';

export const OPENVPN_FORMAT='openvpn';
export const OPENVPN_NAME='OpenVPN';
export const openvpnCategories=['connection','disconnect','authSuccess','authFailure','authPending','tlsError','daemonError','warning','other'] as const;
export type OpenvpnCategory=typeof openvpnCategories[number];
const header=/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})? +(.+)$/u;
const endpointPattern='(?:\\[AF_INET6\\])?(?:\\[[0-9a-fA-F:]+\\]|[0-9a-fA-F:]*:[0-9a-fA-F:]+|(?:\\d{1,3}\\.){3}\\d{1,3}):\\d{1,5}';
const peerPrefix=new RegExp('^(?:([^ /]{1,128})/)?('+endpointPattern+') +','u');
const auth=/^TLS: Username\/(?:Password|auth-token) authentication (succeeded|failed|deferred) for username '([^'\r\n]{0,128})'(?: \[CN SET\])?$/u;
const connected=/^\[([^\]\r\n]{1,128})\] Peer Connection Initiated with \[AF_INET6?\]\S+$/u;
const disconnected=/^SIG(?:TERM|USR1)\[soft,([^\]\r\n]{1,128})\] received, client-instance exiting$/u;
const tls=/^(?:TLS Error: (?:TLS handshake failed|TLS key negotiation failed.*|incoming packet authentication failed.*|cannot locate HMAC.*|Unroutable control packet.*)|TLS Auth Error: Auth Username\/Password verification failed for peer|VERIFY ERROR: depth=\d+,.*)$/u;
const native=/^(?:OpenVPN 2\.6\.\d+\b|library versions: |DCO version: |Initialization Sequence Completed$|MULTI: |MULTI_sva: |MULTI_sva |MULTI: Learn: |SENT CONTROL \[|PUSH: Received control message:|TLS: Initial packet from |VERIFY OK: depth=|Control Channel: TLS|Data Channel: cipher |OPTIONS IMPORT: |TUN\/TAP device |UDPv[46] link (?:local|remote):|TCP connection established with |TCP\/UDP: Preserving recently used remote address:)/u;
const warning=/^WARNING: (?:.*(?:OpenVPN|compression|cipher|auth-nocache|--[a-z][a-z-]+|peer certificate|TLS|DCO).*)$/u;
function classify(message:string):{category:OpenvpnCategory;reason:string;username:string|null;cn:string|null}|null {
 const a=auth.exec(message);
 if(a)return {category:a[1]==='succeeded'?'authSuccess':a[1]==='failed'?'authFailure':'authPending',reason:'Autenticación '+a[1],username:a[2]||null,cn:null};
 const c=connected.exec(message);
 if(c)return {category:'connection',reason:'Inicio de conexión del peer',username:null,cn:c[1]};
 const d=disconnected.exec(message);
 if(d)return {category:'disconnect',reason:d[1],username:null,cn:null};
 if(/^SENT CONTROL \[[^\]\r\n]{1,128}\]: 'AUTH_FAILED(?:,[^'\r\n]*)?' \(status=\d+\)$/u.test(message))return {category:'authFailure',reason:'AUTH_FAILED enviado',username:null,cn:null};
 if(tls.test(message))return {category:'tlsError',reason:message.startsWith('VERIFY ERROR')?'Verificación de certificado':message.startsWith('TLS Auth Error')?'Verificación de autenticación':'Error TLS',username:null,cn:null};
 if(/^(?:Exiting due to fatal error|Options error: .+)$/u.test(message))return {category:'daemonError',reason:'Error del daemon',username:null,cn:null};
 if(warning.test(message))return {category:'warning',reason:'Aviso explícito',username:null,cn:null};
 if(native.test(message))return {category:'other',reason:'Diagnóstico OpenVPN',username:null,cn:null};
 return null;
}
export function parseOpenvpnLine(raw:string,lineNumber:number):LogEntry|null {
 if(raw.length>65536)return null;
 const h=header.exec(raw.replace(/^\uFEFF/u,'').trimEnd());if(!h)return null;
 const wall=h[1]+'T'+h[2]+(h[3]??'');
 const normalized=h[1]+'T'+h[2]+'.'+(h[3]?.slice(1)??'').padEnd(3,'0');
 const date=new Date(normalized+'Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,-1)!==normalized)return null;
 const zone=h[4];let timestamp=wall;
 if(zone){
  if(zone!=='Z'&&(Number(zone.slice(1,3))>23||Number(zone.slice(-2))>59))return null;
  const utc=new Date(wall+zone);if(!Number.isFinite(utc.getTime()))return null;timestamp=utc.toISOString();
 }
 const prefix=peerPrefix.exec(h[5]);
 const message=prefix?h[5].slice(prefix[0].length):h[5];
 const kind=classify(message);if(!kind)return null;
 const endpoint=prefix?.[2]??null;
 if(endpoint){
  const address=endpoint.slice(0,endpoint.lastIndexOf(':')).replace(/^\[AF_INET6\]/u,'').replace(/^\[|\]$/gu,'');
  if(address.includes('.')){
   const parts=address.split('.');
   if(parts.length!==4||parts.some(part=>!/^\d{1,3}$/u.test(part)||Number(part)>255))return null;
  }else{
   const pieces=address.split('::');
   if(pieces.length>2||address.includes(':::'))return null;
   const groups=pieces.flatMap(piece=>piece?piece.split(':'):[]);
   if(groups.some(group=>! /^[0-9a-f]{1,4}$/iu.test(group))||(pieces.length===1?groups.length!==8:groups.length>=8))return null;
  }
 }
 if(endpoint&&Number(endpoint.slice(endpoint.lastIndexOf(':')+1))>65535)return null;
 const level=kind.category==='authFailure'||kind.category==='tlsError'||kind.category==='daemonError'?'ERROR':kind.category==='warning'?'WARNING':'INFO';
 return {format:OPENVPN_FORMAT,lineNumber,timestamp,level,message,raw,metadata:{category:kind.category,reason:kind.reason,username:kind.username,peer:prefix?.[1]??kind.cn,endpoint,explicitZone:!!zone}};
}
export const openvpnParser:LogParser={format:OPENVPN_FORMAT,parseLine:parseOpenvpnLine};