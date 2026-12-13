export const LOG_FILE_EXTENSIONS = ['.log', '.txt', '.json'] as const;
export const LOG_FILE_ACCEPT = LOG_FILE_EXTENSIONS.join(',');

export function isJsonLogFilename(name: string): boolean {
  return name.toLowerCase().endsWith('.json');
}

export function acceptsLogFilename(name: string): boolean {
  return LOG_FILE_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension));
}
