import { isJoomlaError, JOOMLA_LEVELS } from '../parsers/joomlaSyntax';
import type { LogEntry } from '../parsers/types';

export const MAX_JOOMLA_CATEGORY_CHARS = 512;
export const MAX_JOOMLA_INCIDENT_MESSAGE_CHARS = 1024;
const MAX_JOOMLA_INCIDENT_KEY_CHARS = 4096;

export const isJoomlaIncident = (level: string) => isJoomlaError(level) || level === 'WARNING';

export const joomlaCategoryAllowed = (value: string) =>
  value.length > 0 && value.length <= MAX_JOOMLA_CATEGORY_CHARS && !/[\r\n\t]/u.test(value);

function incidentKey(level: string, category: string | null, message: string): string | null {
  if (!(JOOMLA_LEVELS as readonly string[]).includes(level) || !isJoomlaIncident(level) ||
    (category !== null && !joomlaCategoryAllowed(category)) || message.length > MAX_JOOMLA_INCIDENT_MESSAGE_CHARS) return null;
  const key = JSON.stringify([level, category, message]);
  return key.length <= MAX_JOOMLA_INCIDENT_KEY_CHARS ? key : null;
}

/** Exact native tuple only; do not normalize message text or use a truncated preview as a key. */
export function joomlaIncidentKey(entry: LogEntry): string | null {
  return incidentKey(entry.level, typeof entry.metadata.category === 'string' ? entry.metadata.category : null, entry.message);
}

export function acceptsJoomlaIncidentKey(value: string): boolean {
  if (value.length > MAX_JOOMLA_INCIDENT_KEY_CHARS) return false;
  try {
    const tuple: unknown = JSON.parse(value);
    return Array.isArray(tuple) && tuple.length === 3 && typeof tuple[0] === 'string' &&
      (tuple[1] === null || typeof tuple[1] === 'string') && typeof tuple[2] === 'string' &&
      incidentKey(tuple[0], tuple[1], tuple[2]) === value;
  } catch { return false; }
}

export function acceptsJoomlaWindow(value: string): boolean {
  if (!/^-?\d{1,15}:-?\d{1,15}$/u.test(value)) return false;
  const [start, end] = value.split(':').map(Number);
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start < end;
}
