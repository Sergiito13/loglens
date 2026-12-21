export const NEXTCLOUD_FORMAT = 'nextcloud';
export const NEXTCLOUD_NAME = 'Nextcloud';

export interface NextcloudRecord {
  reqId: string;
  level: 0 | 1 | 2 | 3 | 4;
  time: string;
  app: string;
  message: string;
  version: string;
  method: string | null;
  url: string | null;
  exception: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value !== '--' && value.trim() ? value : null;
}

/** Require the native JSON envelope; filenames alone do not identify an event. */
export function readNextcloud(raw: string): NextcloudRecord | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let row: unknown;
  try {
    row = JSON.parse(line) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(row)) return null;

  const { reqId, level, time, app, message, version, method, url, exception } = row;
  if (typeof reqId !== 'string' || !reqId.trim() || reqId.length > 256 ||
      (level !== 0 && level !== 1 && level !== 2 && level !== 3 && level !== 4) ||
      typeof time !== 'string' || !time.trim() || time.length > 128 ||
      typeof app !== 'string' || !app.trim() || app === 'admin_audit' ||
      typeof message !== 'string' ||
      typeof version !== 'string' || !/^\d{1,4}(?:\.\d{1,4}){2,3}$/u.test(version)) return null;

  const exceptionClass = isRecord(exception)
    ? optionalText(exception.Exception) ?? optionalText(exception.class)
    : null;
  return { reqId, level, time, app, message, version, method: optionalText(method), url: optionalText(url),
    exception: exceptionClass };
}
