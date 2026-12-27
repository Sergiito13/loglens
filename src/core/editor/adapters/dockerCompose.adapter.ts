import { dockerComposeParser } from '../../logs/parsers/dockerCompose.parser';
import type { EditorAdapter } from './types';

export const dockerComposeEditorAdapter: EditorAdapter = {
  format: dockerComposeParser.format,
  parser: dockerComposeParser,
  problems: [],
  filters: [
  { id: 'dcRecord', label: 'Registro', allLabel: 'Todos', options: [{value:'valid',label:'Líneas válidas'}], matches: () => true },
  { id: 'dcWindow', label: 'Intervalo UTC', allLabel: 'Todo el intervalo', options: [],
    acceptsOption: value => /^-?\d{1,15}:-?\d{1,15}$/u.test(value),
    matches: (entry,value) => {
      if(!entry.timestamp)return false;
      const [start,end]=value.split(':').map(Number);
      const time=Date.parse(entry.timestamp);
      return time>=start&&time<end;
    } },
  {
    id: 'container',
    label: 'Contenedor',
    allLabel: 'Todos los contenedores',
    options: [],
    acceptsText: (value) => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/u.test(value),
    matches: (entry, value) => entry.metadata.container === value,
  }],
  syntax: [
    { pattern: /^[a-zA-Z0-9][a-zA-Z0-9_.-]*(?=[ \t]+\| )/gu, kind: 'id' },
    { pattern: /(?<=^[a-zA-Z0-9][a-zA-Z0-9_.-]*[ \t]+\| )\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})/gu, kind: 'date' },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      message: entry.message,
      fields: [
        { id: 'container', label: 'Contenedor', value: entry.metadata.container },
        { id: 'timestamp', label: 'Fecha (UTC)', value: entry.timestamp?.replace('T', ' ').replace(/Z$/u, '') },
      ],
      actions: [],
    };
  },
};
