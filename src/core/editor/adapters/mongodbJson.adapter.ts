import { isMongoError, MONGODB_LEVELS, mongodbJsonParser } from '../../logs/parsers/mongodbJson.parser';
import type { EditorAdapter, EditorInspectorAction } from './types';

const exactText = (value: string) => value.length > 0 && value.length <= 512 && !/[\r\n\t]/u.test(value);
const exactId = (value: string) => /^\d{1,16}$/u.test(value) && Number.isSafeInteger(Number(value)) && String(Number(value)) === value;
const codeKind = (code: string) => code === 'F' ? 'level-crit' : code === 'E' ? 'level-error' : code === 'W' ? 'level-warn' : 'level-info';

export const mongodbJsonEditorAdapter: EditorAdapter = {
  format: mongodbJsonParser.format,
  parser: mongodbJsonParser,
  problems: [],
  syntax: [
    { pattern: /(?<="\$date"\s*:\s*")[^"\\]+(?=")/gu, kind: 'date' },
    { pattern: /(?<="s"\s*:\s*")(?:F|E|W|I|D[1-5]?)(?=")/gu, kind: ([code]) => codeKind(code) },
  ],
  classifyProblem: () => null,
  filters: [
    { id: 'mongoRecord', label: 'Registro MongoDB', allLabel: 'Todos los registros',
      options: [{value:'valid',label:'Registros válidos'},{value:'timed',label:'Consultas lentas con duración'}],
      matches: (entry,value) => value === 'valid' || (value === 'timed' && entry.metadata.slowQuery === true && typeof entry.metadata.durationMillis === 'number') },
    { id: 'planSummary', label: 'Plan de ejecución', allLabel: 'Todos los planes', options: [], acceptsText:exactText,
      matches: (entry,value) => entry.metadata.planSummary === value },
    { id: 'level', label: 'Nivel', allLabel: 'Todos los niveles',
      options: [{ value: '@mongo-errors', label: 'Error y fatal' }, ...MONGODB_LEVELS.map(value => ({ value, label: value }))],
      matches: (entry, value) => value === '@mongo-errors' ? isMongoError(entry.level) : entry.level === value },
    { id: 'component', label: 'Componente', allLabel: 'Todos los componentes', options: [], acceptsText: exactText, acceptsOption: exactText,
      matches: (entry, value) => entry.metadata.component === value },
    { id: 'context', label: 'Contexto', allLabel: 'Todos los contextos', options: [], acceptsText: exactText, acceptsOption: exactText,
      matches: (entry, value) => entry.metadata.context === value },
    { id: 'namespace', label: 'Namespace', allLabel: 'Todos los namespaces', options: [], acceptsText: exactText,
      matches: (entry, value) => entry.metadata.namespace === value },
    { id: 'eventId', label: 'ID de evento', allLabel: 'Todos los ID', options: [], acceptsText: exactId,
      matches: (entry, value) => String(entry.metadata.eventId) === value },
    { id: 'slowQuery', label: 'Consultas', allLabel: 'Todos los eventos', options: [{ value: 'true', label: 'Consultas lentas registradas' }],
      matches: (entry, value) => value === 'true' && entry.metadata.slowQuery === true },
  ],
  searchValues(entry) {
    const { severityCode, component, context, sourceTimestamp, eventId, namespace, planSummary } = entry.metadata;
    return [entry.message, entry.level, entry.timestamp, severityCode, component, context, sourceTimestamp, eventId, namespace, planSummary, entry.raw];
  },
  inspect(entry) {
    const { severityCode, component, eventId, context, sourceTimestamp, service, namespace, durationMillis, planSummary,
      keysExamined, docsExamined, nreturned, serverTruncated } = entry.metadata;
    const actions: EditorInspectorAction[] = [];
    if (typeof component === 'string' && exactText(component)) actions.push({ id: 'mongo-component', label: 'Ver este componente', filters: { component } });
    if (typeof context === 'string' && exactText(context)) actions.push({ id: 'mongo-context', label: 'Ver este contexto', filters: { context } });
    if (typeof eventId === 'number' && exactId(String(eventId))) actions.push({ id: 'mongo-id', label: 'Ver este ID de evento', filters: { eventId: String(eventId) } });
    return {
      badge: { label: typeof severityCode === 'string' ? severityCode : entry.level, kind: codeKind(String(severityCode)) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
        { id: 'source', label: 'Fecha original', value: sourceTimestamp },
        { id: 'severity', label: 'Severidad original', value: severityCode },
        { id: 'component', label: 'Componente', value: component },
        { id: 'eventId', label: 'ID de evento', value: eventId },
        { id: 'context', label: 'Contexto', value: context },
        { id: 'service', label: 'Servicio', value: service },
        { id: 'namespace', label: 'Namespace', value: namespace },
        { id: 'duration', label: 'Duración (ms)', value: durationMillis },
        { id: 'plan', label: 'Plan de ejecución', value: planSummary },
        { id: 'keys', label: 'Claves examinadas', value: keysExamined },
        { id: 'docs', label: 'Documentos examinados', value: docsExamined },
        { id: 'returned', label: 'Documentos devueltos', value: nreturned },
        { id: 'truncated', label: 'Atributos truncados por servidor', value: serverTruncated === true ? 'Sí' : undefined },
      ],
      actions,
    };
  },
};
