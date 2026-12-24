export const JOOMLA_FORMAT = 'joomla';
export const JOOMLA_NAME = 'Joomla';
export const JOOMLA_LEVELS = ['EMERGENCY', 'ALERT', 'CRITICAL', 'ERROR', 'WARNING', 'NOTICE', 'INFO', 'DEBUG'] as const;
export type JoomlaLevel = typeof JOOMLA_LEVELS[number];
export const isJoomlaError = (level: string) => ['EMERGENCY', 'ALERT', 'CRITICAL', 'ERROR'].includes(level);

export function readJoomlaFields(raw: string): ReadonlyMap<string, number> | null {
  const match = /^#Fields:[ \t]*(.+)$/iu.exec(raw.trim());
  if (!match || match[1].length > 4096) return null;
  const fields = match[1].toLowerCase().split(/[ \t]+/u);
  const index = new Map(fields.map((field, position) => [field, position]));
  if (fields.length > 64 || index.size !== fields.length || fields.some(field => !/^[a-z][a-z0-9_]*$/u.test(field))) return null;
  return index.has('priority') && index.has('message') &&
    (index.has('datetime') || (index.has('date') && index.has('time'))) ? index : null;
}

function readTimestamp(value: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(Z|[+-]\d{2}:\d{2})$/u.exec(value);
  if (!match || match[1].startsWith('0000')) return null;
  const wall = match[1] + 'T' + match[2];
  const local = new Date(wall + 'Z');
  if (!Number.isFinite(local.getTime()) || local.toISOString().slice(0, 19) !== wall) return null;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time.toISOString() : null;
}

/** Tab-delimited native logger layouts. A final message can contain tabs. */
export function readJoomlaRow(raw: string, fields: ReadonlyMap<string, number>) {
  if (raw.startsWith('#') || raw.length > 262_144) return null;
  const values = raw.split('\t');
  const messageIndex = fields.get('message');
  if (messageIndex === fields.size - 1 && values.length > fields.size) {
    values.splice(messageIndex, values.length - messageIndex, values.slice(messageIndex).join('\t'));
  }
  if (values.length !== fields.size) return null;
  const get = (field: string) => values[fields.get(field) ?? -1];
  const priority = get('priority');
  if (!(JOOMLA_LEVELS as readonly string[]).includes(priority)) return null;
  const timestamp = readTimestamp(fields.has('datetime') ? get('datetime') : get('date') + 'T' + get('time') + 'Z');
  if (!timestamp) return null;
  const optional = (field: string) => {
    const value = get(field);
    return value && value !== '-' ? value : null;
  };
  return { timestamp, priority, message: get('message'), category: optional('category'), clientIP: optional('clientip') };
}

export function createJoomlaFieldsState() {
  let fields: ReadonlyMap<string, number> | null = null;
  let joomla = false;
  return (raw: string) => {
    const line = raw.replace(/^\uFEFF/u, '');
    if (/^#Software:/iu.test(line)) {
      joomla = /^#Software:\s*Joomla!?(?:\s|$)/iu.test(line);
      fields = null;
      return { kind: 'software' as const, fields };
    }
    if (/^#Fields:/iu.test(line)) {
      fields = joomla ? readJoomlaFields(line) : null;
      return { kind: 'fields' as const, fields };
    }
    return { kind: !line.trim() || line.startsWith('#') ? 'ignored' as const : 'record' as const, fields };
  };
}

export function countJoomlaMatches(lines: readonly string[]): number {
  const update = createJoomlaFieldsState();
  let matches = 0;
  let directives = 0;
  for (const raw of lines) {
    const { kind, fields } = update(raw);
    if (kind === 'record' && fields && readJoomlaRow(raw, fields)) matches++;
    else if (kind !== 'record') directives++;
  }
  return matches ? matches + directives : 0;
}
