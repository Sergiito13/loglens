import { AUDIT_HOST, AUDIT_OUTCOMES, AUDIT_RECORD_TYPE, auditAccountId, auditSyscallIdentity, linuxAuditdParser } from '../../logs/parsers/linuxAuditd.parser';
import type { EditorAdapter, EditorInspectorAction } from './types';
import { acceptsAuditWindow, matchesAuditWindow } from '../../logs/analysis/linuxAuditdDiagnostics';

function exactEvent(value: string): boolean {
  if (value.length > 300) return false;
  try {
    const key: unknown = JSON.parse(value);
    return Array.isArray(key) && key.length === 2 && (key[0] === null || (typeof key[0] === 'string' && AUDIT_HOST.test(key[0]))) &&
      typeof key[1] === 'string' && /^\d{1,12}\.\d{3}:\d{1,20}$/u.test(key[1]) && JSON.stringify(key) === value;
  } catch { return false; }
}

const outcomes = { success: 'Éxito', failure: 'Fallo', mixed: 'Contradictorio', unknown: 'Sin resultado' };
const bounded = (value:string)=>value.length>0&&value.length<=512&&!/[\r\n\t]/u.test(value);
export const linuxAuditdEditorAdapter: EditorAdapter = {
  format: linuxAuditdParser.format,
  parser: linuxAuditdParser,
  problems: [],
  syntax: [
    { pattern: /(?<=msg=audit\()\d{1,12}\.\d{3}:\d{1,20}(?=\):)/gu, kind: 'date' },
    { pattern: /(?<=^|\s)type=[A-Z][A-Z0-9_]{0,63}(?=\s)/gu, kind: 'level-info' },
  ],
  classifyProblem: () => null,
  filters: [
    {id:'auditRecord',label:'Registro Auditd',allLabel:'Todos los registros',
      options:[{value:'valid',label:'Registros válidos'},{value:'no-host',label:'Sin host explícito'}],
      matches:(entry,value)=>value==='valid'||(value==='no-host'&&entry.metadata.host===null)},
    {id:'auditGrouped',label:'Resultado del evento',allLabel:'Todos los eventos',
      options:[{value:'grouped',label:'Eventos agrupados'},...AUDIT_OUTCOMES.map(value=>({value,label:outcomes[value]}))],
      // Group outcome is resolved in scanMatches across the bounded retained event set.
      matches:()=>false},
    {id:'auditWindow',label:'Intervalo UTC',allLabel:'Todo el intervalo',options:[],acceptsOption:acceptsAuditWindow,matches:matchesAuditWindow},
    {id:'auditSyscallOutcome',label:'Resultado SYSCALL',allLabel:'Todos los resultados SYSCALL',options:AUDIT_OUTCOMES.map(value=>({value,label:outcomes[value]})),
      matches:(entry,value)=>entry.metadata.recordType==='SYSCALL'&&entry.metadata.syscallOutcome===value},
    {id:'auditAvc',label:'Decisión AVC',allLabel:'Todas las decisiones AVC',options:[{value:'denied',label:'Denegado'},{value:'granted',label:'Permitido'},{value:'unknown',label:'No explícito'}],
      matches:(entry,value)=>entry.metadata.recordType==='AVC'&&(entry.metadata.avcDecision??'unknown')===value},
    {id:'auditAuid',label:'AUID',allLabel:'Todos los AUID',options:[],acceptsText:auditAccountId,matches:(entry,value)=>entry.metadata.auid===value},
    {id:'auditUid',label:'UID',allLabel:'Todos los UID',options:[],acceptsText:auditAccountId,matches:(entry,value)=>entry.metadata.uid===value},
    {id:'auditExe',label:'EXE literal',allLabel:'Todos los ejecutables',options:[],acceptsText:bounded,matches:(entry,value)=>entry.metadata.exe===value},
    {id:'auditComm',label:'COMM literal',allLabel:'Todos los nombres de proceso',options:[],acceptsText:bounded,matches:(entry,value)=>entry.metadata.comm===value},
    {id:'auditPath',label:'PATH literal',allLabel:'Todas las rutas',options:[],acceptsText:bounded,matches:(entry,value)=>entry.metadata.pathName===value},
    {id:'auditSyscall',label:'Arch y syscall numérico',allLabel:'Todas las parejas',options:[],
      acceptsText:value=>{const [arch,syscall]=value.split(':');return auditSyscallIdentity(arch,syscall)===value;},
      matches:(entry,value)=>entry.metadata.syscallIdentity===value},
    { id: 'auditType', label: 'Tipo Auditd', allLabel: 'Todos los tipos', options: [],
      acceptsText: value => AUDIT_RECORD_TYPE.test(value), matches: (entry, value) => entry.metadata.recordType === value },
    { id: 'auditHost', label: 'Host Auditd', allLabel: 'Todos los hosts', options: [],
      acceptsText: value => AUDIT_HOST.test(value), matches: (entry, value) => entry.metadata.host === value },
    { id: 'auditEvent', label: 'Clave Auditd (host, ID)', allLabel: 'Todos los eventos', options: [],
      acceptsText: exactEvent, matches: (entry, value) => entry.metadata.eventKey === value },
    { id: 'auditOutcome', label: 'Resultado del registro', allLabel: 'Todos los resultados',
      options: AUDIT_OUTCOMES.map(value => ({ value, label: outcomes[value] })),
      matches: (entry, value) => entry.metadata.outcome === value },
  ],
  searchValues: entry => [entry.message, entry.timestamp, ...Object.values(entry.metadata), entry.raw],
  inspect(entry) {
    const { recordType, auditId, host, eventKey, outcome, auid, uid, exe, comm, pathName, syscallIdentity, syscallOutcome, avcDecision } = entry.metadata;
    const actions: EditorInspectorAction[] = [];
    if (typeof eventKey === 'string' && exactEvent(eventKey)) actions.push({ id: 'audit-event', label: 'Ver registros de este evento', filters: { auditEvent: eventKey } });
    if (typeof recordType === 'string' && AUDIT_RECORD_TYPE.test(recordType)) actions.push({ id: 'audit-type', label: 'Ver este tipo', filters: { auditType: recordType } });
    if (typeof host === 'string' && AUDIT_HOST.test(host)) actions.push({ id: 'audit-host', label: 'Ver este host', filters: { auditHost: host } });
    return { badge: { label: String(recordType), kind: 'level-info' }, message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'recordType', label: 'Tipo del registro', value: recordType },
        { id: 'auditId', label: 'ID nativo del evento', value: auditId },
        { id: 'host', label: 'Host explícito', value: host },
        { id: 'eventKey', label: 'Clave de agrupación', value: eventKey },
        { id: 'auid', label: 'AUID explícito', value: auid },
        { id: 'uid', label: 'UID explícito', value: uid },
        { id: 'exe', label: 'EXE literal', value: exe },
        { id: 'comm', label: 'COMM literal', value: comm },
        { id: 'path', label: 'PATH literal', value: pathName },
        { id: 'syscallPair', label: 'Arch:syscall (sin interpretar)', value: syscallIdentity },
        { id: 'syscallOutcome', label: 'Resultado SYSCALL', value: syscallOutcome },
        { id: 'avc', label: 'Decisión AVC', value: avcDecision },
        { id: 'outcome', label: 'Resultado de este registro (no severidad)', value: typeof outcome === 'string' && Object.hasOwn(outcomes, outcome) ? outcomes[outcome as keyof typeof outcomes] : 'Sin resultado' },
      ], actions };
  },
};
