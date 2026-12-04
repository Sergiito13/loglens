import { nginxErrorParser } from '../../logs/parsers/nginxError.parser';
import { NGINX_PROBLEM_PATTERNS } from '../../logs/analysis/nginxProblemPatterns';
import type { EditorAdapter } from './types';

export const nginxErrorEditorAdapter: EditorAdapter = {
  format: nginxErrorParser.format,
  parser: nginxErrorParser,
  problems: NGINX_PROBLEM_PATTERNS,
  syntax: [
    { pattern: /\b\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}\b/g, kind: 'date' },
    { pattern: /\[(?:debug|info|notice|warn|error|crit|alert|emerg)\]/g, kind: (match) => `level-${match[0].slice(1, -1)}` },
    { pattern: /\b\d+#\d+\b|\*\d+/g, kind: 'id' },
    { pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, kind: 'ip' },
    { pattern: /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|CONNECT|TRACE)\b/g, kind: 'method' },
    { pattern: /(?:https?:\/\/[^\s",]+|\/[\w./?&=%~:@+-]+)/g, kind: 'path' },
  ],
  classifyProblem(entry) {
    return NGINX_PROBLEM_PATTERNS.find(({ test }) => test.test(entry.message))?.id ?? null;
  },
};
