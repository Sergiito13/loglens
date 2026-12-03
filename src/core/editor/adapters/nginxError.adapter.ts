import { nginxErrorParser } from '../../logs/parsers/nginxError.parser';
import { NGINX_PROBLEM_PATTERNS } from '../../logs/analysis/nginxProblemPatterns';
import type { EditorAdapter } from './types';

export const nginxErrorEditorAdapter: EditorAdapter = {
  format: nginxErrorParser.format,
  parser: nginxErrorParser,
  classifyProblem(entry) {
    return NGINX_PROBLEM_PATTERNS.find(({ test }) => test.test(entry.message))?.id ?? null;
  },
};
