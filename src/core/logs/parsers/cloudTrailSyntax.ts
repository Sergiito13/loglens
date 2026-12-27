export const CLOUDTRAIL_FORMAT = 'aws-cloudtrail';
export const CLOUDTRAIL_NAME = 'AWS CloudTrail (JSON)';

export function objectValue(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

const nonempty = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
export function cloudTrailTime(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  const normalized = new Date(time).toISOString();
  // Date.parse silently normalizes invalid calendar dates.
  return normalized.slice(0, 19) === value.slice(0, 19) ? normalized : null;
}

export function isCloudTrailRecord(value: unknown): boolean {
  const event = objectValue(value);
  return Boolean(event && typeof event.eventVersion === 'string' && /^1\.\d+$/.test(event.eventVersion)
    && nonempty(event.eventID) && nonempty(event.eventSource) && nonempty(event.eventName)
    && nonempty(event.awsRegion) && cloudTrailTime(event.eventTime)
    && nonempty(objectValue(event.userIdentity)?.type));
}

/** Tokenize without interpreting braces or key names inside quoted strings. */
function* tokens(text: string) {
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (/\s/.test(char)) { index++; continue; }
    const start = index++;
    if (char === '"') {
      while (index < text.length) {
        const next = text[index++];
        if (next === '\\') index++;
        else if (next === '"') break;
      }
    } else if (!'{}[]:,'.includes(char)) {
      while (index < text.length && !/[\s{}[\]:,"]/.test(text[index])) index++;
    }
    yield { raw: text.slice(start, index), start, end: index };
  }
}

/** Structural scan supports incomplete prefixes; whole-document validity is checked separately. */
export function scanCloudTrail(text: string, onRecord?: (start: number, end: number) => void) {
  let depth = 0;
  let key = '';
  let afterColon = false;
  let inRecords = false;
  let recordStart = -1;
  let hasEvent = false;
  let recordsKeys = 0;
  let hasRecords = false;
  function emit(start: number, end: number) {
    if (!hasEvent) {
      try { hasEvent = isCloudTrailRecord(JSON.parse(text.slice(start, end))); } catch { /* incomplete prefix */ }
    }
    onRecord?.(start, end);
  }
  for (const { raw, start, end } of tokens(text)) {
    if (depth === 0 && raw !== '{') break;
    if (depth === 1) {
      if (afterColon) {
        if (key === 'Records') {
          recordsKeys++;
          if (raw === '[') { hasRecords = true; inRecords = true; }
        }
        afterColon = false;
      } else if (raw.startsWith('"')) {
        try { key = JSON.parse(raw) as string; } catch { key = ''; }
      } else if (raw === ':') afterColon = true;
    } else if (depth === 2 && inRecords) {
      if (raw === ']') inRecords = false;
      else if (raw !== ',') {
        recordStart = start;
        if (raw !== '{' && raw !== '[') { emit(start, end); recordStart = -1; }
      }
    }
    if (raw === '{' || raw === '[') depth++;
    if (raw === '}' || raw === ']') depth--;
    if (depth === 2 && inRecords && recordStart !== -1 && (raw === '}' || raw === ']')) {
      emit(recordStart, end);
      recordStart = -1;
    }
  }
  return { hasRecords, hasEvent, recordsKeys };
}

export function detectCloudTrail(sample: string, truncated: boolean): boolean {
  const input = sample.replace(/^\uFEFF/, '');
  if (!input.trimStart().startsWith('{')) return false;
  if (!truncated) {
    try {
      const root = objectValue(JSON.parse(input));
      if (!Array.isArray(root?.Records) || !root.Records.some(isCloudTrailRecord)) return false;
    } catch { return false; }
  }
  const scan = scanCloudTrail(input);
  return scan.hasRecords && scan.hasEvent && scan.recordsKeys === 1;
}

