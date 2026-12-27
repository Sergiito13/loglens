import { elasticsearchNodeScope, elasticsearchScopeKey } from '../../logs/analysis/elasticsearchServerSummary';
import { ELASTICSEARCH_LEVELS, elasticsearchServerParser, isElasticsearchError } from '../../logs/parsers/elasticsearchServer.parser';
import type { EditorAdapter, EditorFilterDefinition, EditorInspectorAction } from './types';

const exactText = (value: string) => value.length > 0 && value.length <= 512 && !/[\r\n\t]/u.test(value);
const groupFields = [['cluster', 'Clúster'], ['node', 'Nodo'], ['logger', 'Logger'], ['exceptionType', 'Tipo de excepción']] as const;
const badgeKind = (level: string) => level === 'FATAL' ? 'level-crit' : level === 'ERROR' ? 'level-error' : level === 'WARN' ? 'level-warn' : 'level-info';

const exactFilters: EditorFilterDefinition[] = groupFields.map(([id, label]) => ({
  id, label, allLabel: 'Todos', options: [], acceptsText: exactText, acceptsOption: exactText,
  matches: (entry, value) => entry.metadata[id] === value,
}));

export const elasticsearchServerEditorAdapter: EditorAdapter = {
  format: elasticsearchServerParser.format,
  parser: elasticsearchServerParser,
  problems: [],
  syntax: [
    { pattern: /(?<="@timestamp"\s*:\s*")[^"\\]+(?=")/gu, kind: 'date' },
    { pattern: /(?<="log\.level"\s*:\s*")(?:FATAL|ERROR|WARN|INFO|DEBUG|TRACE)(?=")/gu, kind: ([level]) => badgeKind(level) },
  ],
  classifyProblem: () => null,
  filters: [
    {id:'esRecord',label:'Registro Elasticsearch',allLabel:'Todos los registros',
      options:[{value:'valid',label:'Registros válidos'},{value:'exception',label:'Con tipo de excepción'}],
      matches:(entry,value)=>value==='valid'||(value==='exception'&&typeof entry.metadata.exceptionType==='string'&&entry.metadata.exceptionType!=='')},
    {id:'esScope',label:'Identidad de nodo',allLabel:'Todos los nodos',options:[],
      acceptsOption:value=>elasticsearchScopeKey(value)!==null,
      matches:(entry,value)=>{const scope=elasticsearchNodeScope(entry);return !!scope&&JSON.stringify(scope)===value;}},
    { id: 'level', label: 'Nivel', allLabel: 'Todos los niveles',
      options: [{ value: '@elasticsearch-errors', label: 'Error y fatal' }, ...ELASTICSEARCH_LEVELS.map(value => ({ value, label: value }))],
      matches: (entry, value) => value === '@elasticsearch-errors' ? isElasticsearchError(entry.level) : entry.level === value },
    ...exactFilters,
  ],
  searchValues(entry) {
    return [entry.message, entry.level, entry.timestamp, ...Object.values(entry.metadata), entry.raw];
  },
  inspect(entry) {
    const { metadata } = entry;
    const actions: EditorInspectorAction[] = [];
    for (const [id,label] of groupFields) {
      const value = metadata[id];
      if (typeof value === 'string' && exactText(value)) actions.push({ id: 'elasticsearch-' + id, label: 'Filtrar ' + label, filters: { [id]: value } });
    }
    const fields = [
      { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp },
      { id: 'sourceTimestamp', label: 'Fecha original', value: metadata.sourceTimestamp },
      ...groupFields.map(([id, label]) => ({ id, label, value: metadata[id] })),
      { id: 'clusterUuid', label: 'UUID clúster', value: metadata.clusterUuid },
      { id: 'nodeId', label: 'ID nodo', value: metadata.nodeId },
      { id: 'thread', label: 'Hilo', value: metadata.thread },
      { id: 'service', label: 'Servicio', value: metadata.service },
      { id: 'dataset', label: 'Dataset', value: metadata.dataset },
      { id: 'ecs', label: 'Versión ECS', value: metadata.ecsVersion },
      { id: 'exceptionMessage', label: 'Mensaje de excepción', value: metadata.exceptionMessage },
    ];
    return {
      badge: { label: entry.level, kind: badgeKind(entry.level) },
      message: entry.message, fields, actions,
      sections: typeof metadata.stackTrace === 'string' ? [{ id: 'stackTrace', label: 'Traza de excepción', text: metadata.stackTrace }] : [],
    };
  },
};
