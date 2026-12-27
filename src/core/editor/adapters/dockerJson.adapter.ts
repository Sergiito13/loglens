import { parseDockerWindow } from '../../logs/analysis/dockerJsonSummary';
import { dockerJsonParser } from '../../logs/parsers/dockerJson.parser';
import type { EditorAdapter } from './types';

export const dockerJsonEditorAdapter: EditorAdapter = {
  format: dockerJsonParser.format, parser: dockerJsonParser, problems: [],
  syntax: [{ pattern: /"time"\s*:\s*"\d{4}-\d{2}-\d{2}T[^"]+Z"/gu, kind: 'date' }],
  classifyProblem: () => null,
  filters: [
    { id: 'stream', label: 'Flujo', allLabel: 'Ambos flujos', options: [{value:'valid',label:'Registros válidos'}, ...['stdout','stderr'].map(value => ({value,label:value}))],
      matches: (entry,value) => value === 'valid' || entry.metadata.stream === value },
    { id: 'dockerWindow', label: 'Tramo UTC', allLabel: 'Todo el archivo', options: [], acceptsOption: value => parseDockerWindow(value) !== null,
      matches: (entry,value) => {
        const window = parseDockerWindow(value);
        const time = entry.timestamp ? Date.parse(entry.timestamp) : Number.NaN;
        return !!window && time >= window[0] && time < window[1];
      } },
    { id: 'shape', label: 'Mensaje', allLabel: 'Todos los mensajes', options: [{value:'multiline',label:'Multilínea'},{value:'unterminated',label:'Sin LF final'}],
      matches: (entry,value) => value === 'multiline' ? entry.metadata.multiline === true : entry.metadata.terminated === false },
  ],
  searchValues: entry => [entry.message, entry.metadata.stream, entry.metadata.sourceTimestamp],
  inspect(entry) {
    return { badge: {label:entry.level,kind:'level-info'}, message:entry.message,
      fields: [
        {id:'time',label:'Fecha original UTC',value:entry.metadata.sourceTimestamp},
        {id:'stream',label:'Flujo',value:entry.metadata.stream},
        {id:'multiline',label:'Saltos internos',value:entry.metadata.multiline ? 'Sí' : 'No'},
        {id:'terminated',label:'LF final',value:entry.metadata.terminated ? 'Sí' : 'No'},
      ], actions: [{id:'docker-stream', label:'Ver este flujo',filters:{stream:entry.level}}],
      sections: entry.metadata.multiline ? [{id:'decoded',label:'Mensaje decodificado',text:entry.message}] : [],
    };
  },
};
