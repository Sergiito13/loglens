export const TRAEFIK_ACCESS_FORMAT = 'traefik-access';
export const TRAEFIK_ACCESS_NAME = 'Traefik Access Log (JSON)';

const timestampPattern = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d{1,9})?(Z|[+-]\d\d:\d\d)$/u;
const methodPattern = /^[!#$%&'*+.^_a-zA-Z0-9|~-]{1,32}$/u;

export function traefikTimestamp(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = timestampPattern.exec(value);
  if (!match) return undefined;
  const [, local, fraction = '', offset] = match;
  const wallTime = new Date(local + 'Z');
  if (!Number.isFinite(+wallTime) || wallTime.toISOString().slice(0, 19) !== local) return undefined;
  const utc = new Date(local + offset);
  if (!Number.isFinite(+utc) || utc.getUTCFullYear() < 0 || utc.getUTCFullYear() > 9999) return undefined;
  return utc.toISOString().slice(0, 19) + fraction + 'Z';
}

export function traefikStatus(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599;
}

export function traefikCounter(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function hasInvalidPathChars(path: string): boolean {
  if (/\s/u.test(path)) return true;
  for (let i = 0; i < path.length; i++) {
    const code = path.charCodeAt(i);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

type AccessFields = Record<string, unknown> & {
  RequestMethod: string;
  RequestPath: string;
  DownstreamStatus: number;
};

export function readTraefikAccess(raw: string): { fields: AccessFields; timestamp: string } | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let fields: Record<string, unknown>;
  try {
    fields = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  const timestamp = traefikTimestamp(fields.StartUTC) ?? traefikTimestamp(fields.StartLocal);
  const method = fields.RequestMethod;
  const path = fields.RequestPath;
  if (!timestamp || typeof method !== 'string' || !methodPattern.test(method) ||
      typeof path !== 'string' || !path ||
      (!path.startsWith('/') && method !== 'CONNECT' && !(path === '*' && method === 'OPTIONS')) ||
      hasInvalidPathChars(path) ||
      !traefikStatus(fields.DownstreamStatus)) return null;

  // Require additional evidence beyond generic HTTP request fields.
  if (!traefikCounter(fields.Duration) && !traefikStatus(fields.OriginStatus) &&
      fields.OriginStatus !== 0 &&
      ![fields.RouterName, fields.ServiceName, fields.entryPointName].some(
        value => typeof value === 'string' && value.trim() !== '',
      )) return null;

  return { fields: fields as AccessFields, timestamp };
}
