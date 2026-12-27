import { cloudTrailParser } from '../../logs/parsers/cloudTrail.parser';
import type { EditorAdapter } from './types';

/** The editor displays original physical lines, not synthetic per-record lines. */
export const cloudTrailEditorAdapter: EditorAdapter = {
  format: cloudTrailParser.format,
  parser: cloudTrailParser,
  problems: [],
  filters: [],
  syntax: [{ pattern: /"[^"\\]+"(?=\s*:)/g, kind: 'level-info' }],
  classifyProblem: () => null,
  inspect(entry) {
    return { message: entry.message, fields: [], actions: [] };
  },
};

