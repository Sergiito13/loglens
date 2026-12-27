import { syslogParser, SYSLOG_FACILITIES, SYSLOG_LEVELS } from '../../logs/parsers/syslog.parser';
import type { LogEntry } from '../../logs/parsers/types';
import type { EditorAdapter, EditorInspectorAction } from './types';

const exactText = (limit: number) => (value: string) => value.length <= limit && /^[!-~]+$/u.test(value);
const isError = (entry: LogEntry) => typeof entry.metadata.severity === 'number' && entry.metadata.severity <= 3;

const kind = (level: string) => SYSLOG_LEVELS.slice(0, 3).some(value => value === level) ? 'level-crit'
  : level === 'ERROR' ? 'level-error' : level === 'WARNING' ? 'level-warn' : 'level-info';

function syslogWindow(value:string){
  if (!/^-?\d{1,16}:-?\d{1,16}$/u.test(value)) return null;
  const [start,end]=value.split(':').map(Number);
  return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&end>start?[start,end] as const:null;
}

export const syslogEditorAdapter: EditorAdapter = {
  format: syslogParser.format,
  parser: syslogParser,
  problems: [],
  filters: [
    {id:'syslogRecord',label:'Registro',allLabel:'Todos los registros',options:[{value:'valid',label:'Registros válidos'},{value:'incident',label:'Errores y avisos'}],matches:(entry,value)=>value==='valid'||(value==='incident'&&(isError(entry)||entry.level==='WARNING'))},
    {id:'syslogWindow',label:'Tramo de incidencias UTC',allLabel:'Todos los tramos',options:[],acceptsOption:v=>syslogWindow(v)!==null,
      matches:(entry,value)=>{const range=syslogWindow(value),time=entry.timestamp?Date.parse(entry.timestamp):NaN;return !!range&&time>=range[0]&&time<range[1]&&(isError(entry)||entry.level==='WARNING');}},
    { id: 'level', label: 'Severidad', allLabel: 'Todas las severidades',
      options: [{ value: '@syslog-errors', label: 'Errores (0–3)' }, ...SYSLOG_LEVELS.map(value => ({ value, label: value }))],
      matches: (entry, value) => value === '@syslog-errors' ? isError(entry) : entry.level === value },
    { id: 'facility', label: 'Facility', allLabel: 'Todas las facilities',
      options: SYSLOG_FACILITIES.map(value => ({ value, label: value })),
      matches: (entry, value) => entry.metadata.facilityName === value },
    { id: 'host', label: 'Host', allLabel: 'Todos los hosts', options: [],
      acceptsText: exactText(255), matches: (entry, value) => entry.metadata.host === value },
    { id: 'app', label: 'Servicio', allLabel: 'Todos los servicios', options: [],
      acceptsText: exactText(48), matches: (entry, value) => entry.metadata.app === value },
    { id: 'variant', label: 'Variante', allLabel: 'Ambos formatos',
      options: ['RFC3164', 'RFC5424'].map(value => ({ value, label: value })),
      matches: (entry, value) => entry.metadata.variant === value },
  ],
  syntax: [
    { pattern: /^<(?:0|[1-9]\d{0,2})>/g, kind: ([value]) => kind(SYSLOG_LEVELS[Number(value.slice(1, -1)) % 8]) },
    { pattern: /(?<=^<\d{1,3}>1 )\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:\d{2})/g, kind: 'date' },
    { pattern: /(?:^|(?<=^<\d{1,3}>))(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]\d \d{2}:\d{2}:\d{2}/g, kind: 'date' },
  ],
  classifyProblem: () => null,
  searchValues(entry) {
    const { host, app, procId, msgId, sourceTimestamp, facilityName, variant, structuredData } = entry.metadata;
    return [entry.message, entry.level, host, app, procId, msgId, sourceTimestamp, facilityName, variant, structuredData];
  },
  inspect(entry) {
    const { host, app, procId, msgId, sourceTimestamp, variant, priority, facilityName, severity, structuredData } = entry.metadata;
    const actions: EditorInspectorAction[] = [];
    if (typeof host === 'string') actions.push({ id: 'syslog-host', label: 'Ver este host', filters: { host } });
    if (typeof app === 'string') actions.push({ id: 'syslog-app', label: 'Ver este servicio', filters: { app } });
    return {
      badge: { label: entry.level, kind: kind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'variant', label: 'Formato', value: variant },
        { id: 'time', label: 'Fecha original', value: sourceTimestamp },
        { id: 'utc', label: 'Fecha UTC', value: entry.timestamp },
        { id: 'host', label: 'Host', value: host },
        { id: 'app', label: 'Servicio', value: app },
        { id: 'pid', label: 'ID de proceso', value: procId },
        { id: 'msgId', label: 'ID de mensaje', value: msgId },
        { id: 'priority', label: 'PRI', value: priority },
        { id: 'facility', label: 'Facility', value: facilityName },
        { id: 'severity', label: 'Severidad (0–7)', value: severity },
      ],
      sections: typeof structuredData === 'string' ? [{ id: 'syslog-data', label: 'Datos estructurados (originales)', text: structuredData.slice(0, 4096) }] : [],
      actions,
    };
  },
};
