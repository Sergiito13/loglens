export const IIS_W3C_FORMAT = 'iis-w3c';
export const IIS_W3C_NAME = 'IIS Access (W3C)';

const fieldTag = /^#Fields:[ \t]*(.*)$/iu;
const token = /^[!#$%&'*+.^_\x60|~\w-]{1,32}$/u;
const stamp = /^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/u;
const names = /^(?:[a-z][\w-]*(?:\([\w-]+\))?)$/iu;

export function readIisFields(raw: string): ReadonlyMap<string, number> | null {
  const match = fieldTag.exec(raw.replace(/^\uFEFF/u, '').trim());
  if (!match || match[1].length > 4096) return null;
  const fields = match[1].toLowerCase().split(/[ \t]+/u);
  if (fields.length > 128 || fields.some((name) => !names.test(name))) return null;
  const index = new Map(fields.map((field, position) => [field, position]));
  if (index.size !== fields.length || !['date', 'time', 'cs-method', 'cs-uri-stem'].every((name) => index.has(name))) return null;
  return index;
}

export function readIisRecord(line: string, fields: ReadonlyMap<string, number>) {
  const raw = line.trim();
  if (!raw || raw.startsWith('#') || raw.length > 65_536) return null;
  const values = raw.split(/[ \t]+/u, fields.size + 1);
  if (values.length !== fields.size) return null;
  const get = (name: string) => {
    const index = fields.get(name);
    return index === undefined || values[index] === '-' ? null : values[index];
  };
  const wall = `${get('date')}T${get('time')}`;
  if (!stamp.test(wall)) return null;
  const timestamp = `${wall}Z`;
  const utc = new Date(timestamp);
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 19) !== wall) return null;
  const method = get('cs-method');
  const path = get('cs-uri-stem');
  const status = get('sc-status');
  if (method !== null && !token.test(method)) return null;
  if (status !== null && !/^[1-5]\d{2}$/u.test(status)) return null;
  return { timestamp, method, path, status: status === null ? null : Number(status), get };
}

export function countIisW3cMatches(lines: readonly string[]): number {
  let index: ReadonlyMap<string, number> | null = null;
  let software: 'iis' | 'other' | undefined;
  let matches = 0;
  let directives = 0;
  for (const raw of lines) {
    const line = raw.replace(/^\uFEFF/u, '').trim();
    if (/^#Software:/iu.test(line)) {
      software = /^#Software:\s*(?:Microsoft\s+)?(?:Internet Information Services|IIS)(?:[\s\d./-]|$)/iu.test(line) ? 'iis' : 'other';
      index = null;
    }
    if (/^#Fields:/iu.test(line)) index = readIisFields(line);
    if (line.startsWith('#')) {
      if (/^#(?:Software|Version|Date|Fields):/iu.test(line)) directives++;
      continue;
    }
    if (!index || software === 'other') continue;
    const iisColumns = index.has('sc-substatus') && index.has('sc-win32-status');
    if ((software === 'iis' || iisColumns) && readIisRecord(line, index)) matches++;
  }
  return matches === 0 ? 0 : matches + directives;
}
