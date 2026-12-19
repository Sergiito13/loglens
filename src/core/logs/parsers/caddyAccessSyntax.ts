export const CADDY_ACCESS_FORMAT = 'caddy-access';
export const CADDY_ACCESS_NAME = 'Caddy Access Log (JSON)';

const methodPattern = /^[!#$%&'*+.^_a-zA-Z0-9|~-]{1,32}$/u;
const loggerPattern = /^http\.log\.access(?:\.[^\s.]+(?:\.[^\s.]+)*)?$/u;

type AccessFields = Record<string, unknown> & {
  request: { method: string; uri: string; host: string };
  status: number;
};

export function readCaddyAccess(raw: string): { fields: AccessFields; timestamp: string } | null {
  const line = raw.trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return null;
  let fields: Record<string, unknown>;
  try {
    fields = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof fields.logger !== 'string' || !loggerPattern.test(fields.logger) ||
      typeof fields.ts !== 'number' || !Number.isFinite(fields.ts) || fields.ts < 0 ||
      typeof fields.status !== 'number' || !Number.isInteger(fields.status) ||
      (!(fields.status >= 100 && fields.status <= 599) && !(fields.status === 0 && fields.msg === 'NOP'))) return null;
  const date = new Date(fields.ts * 1000);
  if (!Number.isFinite(+date) || date.getUTCFullYear() > 9999) return null;
  const request = fields.request as Record<string, unknown> | null | undefined;
  if (!request || typeof request !== 'object' ||
      typeof request.method !== 'string' || !methodPattern.test(request.method) ||
      typeof request.uri !== 'string' || !request.uri || /[\s\p{Cc}]/u.test(request.uri) ||
      (!request.uri.startsWith('/') && request.method !== 'CONNECT' &&
        !(request.method === 'OPTIONS' && request.uri === '*')) ||
      typeof request.host !== 'string' || !request.host || /[\s\p{Cc}/?#@]/u.test(request.host) ||
      request.host.length > 512) return null;
  return { fields: fields as AccessFields, timestamp: date.toISOString() };
}
