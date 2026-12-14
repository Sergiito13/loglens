export const LOG_FILE_EXTENSIONS = ['.log', '.txt', '.json', '.err', '.jsonl', '.ndjson'] as const;
export const LOG_FILE_ACCEPT = LOG_FILE_EXTENSIONS.join(',');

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

export function acceptsLogFilename(name: string): boolean {
  return LOG_FILE_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension));
}
