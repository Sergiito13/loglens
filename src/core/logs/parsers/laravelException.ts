import type { LogEntry } from './types';

export const LARAVEL_LEVELS = ['DEBUG', 'INFO', 'NOTICE', 'WARNING', 'ERROR', 'CRITICAL', 'ALERT', 'EMERGENCY'] as const;

export interface LaravelExceptionIdentity {
  exceptionClass: string;
  location: { path: string; line: number } | null;
}

export const normalizeExceptionClass = (value: string) =>
  value.trim().replace(/^\\+/u, '').replace(/\\+/gu, '\\');

export function extractLaravelException(body: string): LaravelExceptionIdentity | null {
  const match = /\[object\] \((\\*[A-Za-z_]\w*(?:\\+[A-Za-z_]\w*)*)(?=\(code:|\s*:)/u.exec(body);
  if (!match) return null;
  const exceptionClass = normalizeExceptionClass(match[1]);
  const unknown = { exceptionClass, location: null };
  const suffix = body.slice(match.index + match[0].length);
  const code = /^\(code:[^)]*\): /u.exec(suffix);
  if (!code) return unknown;

  // The formatter writes the throw site at the end of the exception header.
  const description = suffix.slice(code[0].length);
  const quote = /(?<!\\)(?:\\\\)*"/u.exec(description);
  const header = quote ? description.slice(0, quote.index) : description;
  const end = /:(\d+)\)\s*$/u.exec(header);
  if (!end) return unknown;
  const line = Number(end[1]);
  if (!Number.isSafeInteger(line) || line < 1) return unknown;

  const beforeLine = header.slice(0, end.index);
  let start: number | undefined;
  for (const marker of beforeLine.matchAll(/ at (?=[A-Za-z]:[/\\]|\\?\/|\\\\)/gu)) {
    start = marker.index + marker[0].length;
  }
  if (start === undefined) return unknown;

  const rawPath = beforeLine.slice(start);
  // Accept JSON-escaped Monolog paths and plain Windows paths. Preserve case and segments.
  const unc = rawPath.startsWith('\\\\');
  const drive = /^[A-Za-z]:[/\\]/u.test(rawPath);
  const plainWindows = (unc && !rawPath.startsWith('\\\\\\\\')) || /^[A-Za-z]:\\(?!\\|\/)/u.test(rawPath);
  let path = rawPath;
  if (!plainWindows) {
    try {
      path = JSON.parse('"' + rawPath + '"') as string;
    } catch {
      return unknown;
    }
  }
  if (drive) path = path.replace(/\\/gu, '/');
  if (unc) path = '\\\\' + path.slice(2).replace(/\\/gu, '/');
  return { exceptionClass, location: { path, line } };
}

export function laravelExceptionKey(identity: LaravelExceptionIdentity): string {
  return JSON.stringify([identity.exceptionClass, identity.location?.path, identity.location?.line]);
}

export function laravelExceptionIdentity(entry: LogEntry): LaravelExceptionIdentity | null {
  const { exceptionClass, exceptionPath, exceptionLine } = entry.metadata;
  if (typeof exceptionClass !== 'string') return null;
  return {
    exceptionClass,
    location: typeof exceptionPath === 'string' && typeof exceptionLine === 'number'
      ? { path: exceptionPath, line: exceptionLine } : null,
  };
}

export function laravelExceptionLabel(identity: LaravelExceptionIdentity): string {
  return identity.location ? `${identity.location.path}:${identity.location.line}` : 'Ubicación desconocida';
}
