export const LOG_FILE_EXTENSIONS = ['.log', '.txt', '.json', '.err', '.jsonl', '.ndjson', '.slow', '.slowlog', '.xml', '.php'] as const;
export const LOG_FILE_ACCEPT = [...LOG_FILE_EXTENSIONS, '.out', 'text/plain'].join(',');

export function isJsonLogFilename(name: string): boolean {
  return name.toLowerCase().endsWith('.json');
}

export function isMysqlErrorLogFilename(name: string): boolean {
  return name.toLowerCase().endsWith('.err');
}

export function isNdjsonLogFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.jsonl') || lower.endsWith('.ndjson');
}

export function isPhpFpmSlowLogFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.endsWith('.slow') || lower.endsWith('.slowlog');
}

export function isCatalinaOutFilename(name: string): boolean {
  return /^catalina\.out(?:\.\d+)?$/u.test(name.toLowerCase());
}

export function acceptsLogFilename(name: string): boolean {
  const lower = name.toLowerCase();
  return /^(?:php[-_]error(?:\.log|_log))(?:\.\d+)?$/u.test(lower) || /^audit\.log\.\d+$/u.test(lower) || isCatalinaOutFilename(lower) || /^rabbit(?:@[^/\\]+)?\.log\.\d+$/u.test(lower) || /^mongo(?:d|s|db)\.log\.\d{4}-\d{2}-\d{2}t\d{2}-\d{2}-\d{2}z?$/u.test(lower) || /-json\.log\.\d+$/u.test(lower) || /^errorlog(?:\.\d+)?$/u.test(lower) || lower === 'error_log' || lower === 'syslog' || lower === 'messages' || LOG_FILE_EXTENSIONS.some((extension) => lower.endsWith(extension));
}
