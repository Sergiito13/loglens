import { isPhpError, phpErrorParser, PHP_ERROR_LEVELS } from '../../logs/parsers/phpError.parser';
import type { EditorAdapter } from './types';
import { acceptsPhpIncident, acceptsPhpLocation, phpIncidentKey, phpLocationKey } from '../../logs/analysis/phpErrorDiagnostics';

const levelKind = (level: string) => isPhpError(level) ? 'level-error' : level === 'Warning' || level === 'Deprecated'
  ? 'level-warn' : 'level-info';
const valid = (value: string) => value.length > 0 && value.length <= 512 && !/[\r\n\t]/u.test(value);

export const phpErrorEditorAdapter: EditorAdapter = {
  format: phpErrorParser.format, parser: phpErrorParser, problems: [],
  filters: [
    { id: 'phpRecord', label: 'Registro PHP', allLabel: 'Todos los registros',
      options: [{value:'valid',label:'Eventos válidos'},{value:'errors',label:'Errores nativos'},
        {value:'trace',label:'Con traza'},{value:'undated',label:'Zona no resuelta'},{value:'missing-location',label:'Sin origen explícito'}],
      matches: (entry,value) => value==='valid' || (value==='errors' && isPhpError(entry.level)) ||
        (value==='trace' && Number(entry.metadata.endLineNumber)>entry.lineNumber) ||
        (value==='undated' && !entry.timestamp?.endsWith('Z')) ||
        (value==='missing-location' && (typeof entry.metadata.sourceFile!=='string'||typeof entry.metadata.sourceLine!=='number')) },
    { id:'phpLocation',label:'Ubicación de código',allLabel:'Todas las ubicaciones',options:[],
      acceptsOption:acceptsPhpLocation,matches:(entry,value)=>phpLocationKey(entry)===value },
    { id:'phpIncident',label:'Diagnóstico exacto',allLabel:'Todos los diagnósticos',options:[],
      acceptsOption:acceptsPhpIncident,matches:(entry,value)=>phpIncidentKey(entry)===value },
    { id: 'phpLevel', label: 'Nivel PHP', allLabel: 'Todos los niveles',
      options: PHP_ERROR_LEVELS.map(value => ({ value, label: value })), matches: (entry, value) => entry.level === value },
    { id: 'phpFile', label: 'Archivo de origen exacto', allLabel: 'Todos los archivos',
      options: [], acceptsText: valid, matches: (entry, value) => entry.metadata.sourceFile === value },
    { id: 'phpException', label: 'Clase de excepción exacta', allLabel: 'Todas las excepciones',
      options: [], acceptsText: valid, matches: (entry, value) => entry.metadata.exceptionClass === value },
  ],
  syntax: [
    { pattern: /^\[\d{2}-[A-Za-z]{3}-\d{4} \d{2}:\d{2}:\d{2}(?: [^\]]+)?\]/gu, kind: 'date' },
    { pattern: /(?<=PHP )(?:Fatal error|Parse error|Recoverable fatal error|Catchable fatal error|Warning|Notice|Deprecated|Strict Standards)(?=:)/gu,
      kind: ([level]) => levelKind(level) },
  ],
  classifyProblem: () => null,
  inspect(entry) {
    return {
      badge: { label: entry.level, kind: levelKind(entry.level) },
      message: entry.message,
      fields: [
        { id: 'timestamp', label: entry.timestamp?.endsWith('Z') ? 'Fecha UTC' : 'Fecha del registro (zona no resuelta)', value: entry.timestamp },
        { id: 'timezone', label: 'Zona original', value: entry.metadata.logTimezone || null },
        { id: 'sourceFile', label: 'Archivo de origen', value: entry.metadata.sourceFile },
        { id: 'sourceLine', label: 'Línea de código fuente', value: entry.metadata.sourceLine },
        { id: 'exceptionClass', label: 'Clase de excepción', value: entry.metadata.exceptionClass },
      ],
      actions: [],
    };
  },
};
