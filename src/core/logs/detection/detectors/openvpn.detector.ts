import { OPENVPN_FORMAT, OPENVPN_NAME, parseOpenvpnLine } from '../../parsers/openvpn.parser';
import type { LogDetector } from '../types';
const identity=/^(?:OpenVPN 2\.6\.\d+\b|MULTI: |MULTI_sva: |\[[^\]]+\] Peer Connection Initiated with |TLS: Username\/(?:Password|auth-token) authentication |SIG(?:TERM|USR1)\[soft,.*client-instance exiting$|SENT CONTROL \[[^\]]+\]: 'AUTH_FAILED)/u;
export const openvpnDetector:LogDetector={
 id:OPENVPN_FORMAT,name:OPENVPN_NAME,matches:line=>parseOpenvpnLine(line,1)!==null,
 countSampleMatches(lines){
  const entries=lines.map((line,i)=>parseOpenvpnLine(line,i+1)).filter(entry=>entry!==null);
  return entries.some(entry=>identity.test(entry.message)||(entry.metadata.endpoint!==null&&entry.metadata.category==='tlsError'))?entries.length:0;
 }
};