import { isRabbitmqError, MAX_RABBITMQ_GROUP_CHARS, RABBITMQ_LEVELS, RABBITMQ_PID, rabbitmqJsonParser } from '../../logs/parsers/rabbitmqJson.parser';
import type { EditorAdapter, EditorInspectorAction } from './types';

const exactText = (value: string) => value.length > 0 && value.length <= MAX_RABBITMQ_GROUP_CHARS && !/[\r\n\t]/u.test(value);
const exactPid = (value: string) => value.length <= 64 && RABBITMQ_PID.test(value);
const levelKind = (level: string) => isRabbitmqError(level) ? 'level-error' : level === 'WARNING' ? 'level-warn' : 'level-info';

export const rabbitmqJsonEditorAdapter: EditorAdapter = {
  format: rabbitmqJsonParser.format,
  parser: rabbitmqJsonParser,
  problems: [],
  syntax: [
    { pattern: /(?<="time"\s*:\s*")[^"\\]+(?=")/gu, kind: 'date' },
    { pattern: /(?<="level"\s*:\s*")(?:debug|info|notice|warning|error|critical|alert|emergency)(?=")/gu, kind: ([level]) => levelKind(level.toUpperCase()) },
  ],
  classifyProblem: () => null,
  filters: [
    {id:'rabbitRecord',label:'Registro',allLabel:'Todos',options:[
      {value:'valid',label:'Eventos válidos'},{value:'incident',label:'Errores y avisos'},{value:'missing-domain',label:'Sin dominio'}],
      matches:(entry,value)=>value==='valid'||(value==='incident'?(isRabbitmqError(entry.level)||entry.level==='WARNING'):!entry.metadata.domain)},
    {id:'rabbitModule',label:'Módulo Erlang',allLabel:'Todos los módulos',options:[],acceptsOption:exactText,matches:(entry,value)=>entry.metadata.module===value},
    {id:'rabbitWindow',label:'Intervalo UTC',allLabel:'Todo el intervalo',options:[],acceptsOption:value=>/^-?\d{1,15}:-?\d{1,15}$/u.test(value),
      matches:(entry,value)=>{const [start,end]=value.split(':').map(Number);const time=Date.parse(entry.timestamp??'');return time>=start&&time<end;}},
    { id: 'rabbitLevel', label: 'Nivel RabbitMQ', allLabel: 'Todos los niveles',
      options: [{ value: '@rabbit-errors', label: 'Errores y críticos' }, ...RABBITMQ_LEVELS.map(value => ({ value, label: value }))],
      matches: (entry, value) => value === '@rabbit-errors' ? isRabbitmqError(entry.level) : value === entry.level },
    { id: 'rabbitDomain', label: 'Dominio RabbitMQ', allLabel: 'Todos los dominios', options: [],
      acceptsText: exactText, matches: (entry, value) => entry.metadata.domain === value },
    { id: 'rabbitPid', label: 'PID Erlang', allLabel: 'Todos los procesos', options: [],
      acceptsText: exactPid, matches: (entry, value) => entry.metadata.pid === value },
  ],
  searchValues: entry => [entry.message, entry.timestamp, entry.level, ...Object.values(entry.metadata), entry.raw],
  inspect(entry) {
    const { domain, pid, sourceTimestamp, severity, module, mfa, sourceFile, sourceLine } = entry.metadata;
    const actions: EditorInspectorAction[] = [];
    if (typeof domain === 'string' && exactText(domain)) actions.push({ id: 'rabbit-domain', label: 'Ver este dominio', filters: { rabbitDomain: domain } });
    if (typeof pid === 'string' && exactPid(pid)) actions.push({ id: 'rabbit-pid', label: 'Ver este PID', filters: { rabbitPid: pid } });
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) }, message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'sourceTimestamp', label: 'Fecha original', value: sourceTimestamp },
        { id: 'level', label: 'Nivel explícito', value: severity },
        { id: 'domain', label: 'Dominio', value: domain },
        { id: 'pid', label: 'PID Erlang', value: pid },
        { id: 'module', label: 'Módulo', value: module },
        { id: 'mfa', label: 'Módulo, función y aridad', value: mfa },
        { id: 'sourceFile', label: 'Archivo de código', value: sourceFile },
        { id: 'sourceLine', label: 'Línea de código (no del log)', value: sourceLine },
      ],
      actions,
    };
  },
};
