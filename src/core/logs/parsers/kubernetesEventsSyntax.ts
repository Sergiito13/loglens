export const KUBERNETES_EVENTS_FORMAT = 'kubernetes-events';
export const KUBERNETES_EVENTS_NAME = 'Kubernetes Events (JSON)';

export function jsonRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function isEventListKind(kind: unknown, version: unknown): boolean {
  return (kind === 'EventList' && (version === 'v1' || version === 'events.k8s.io/v1'))
    || (kind === 'List' && version === 'v1');
}

export function isKubernetesEvent(value: unknown): boolean {
  const event = jsonRecord(value);
  if (!event || event.kind !== undefined && event.kind !== 'Event') return false;
  if (event.apiVersion !== undefined && event.apiVersion !== 'v1' && event.apiVersion !== 'events.k8s.io/v1') return false;
  const resource = jsonRecord(event.regarding) ?? jsonRecord(event.involvedObject);
  return Boolean(resource && typeof resource.kind === 'string' && typeof resource.name === 'string'
    && typeof event.reason === 'string' && event.reason.trim() && typeof event.type === 'string'
    && event.type.trim() && (typeof event.note === 'string' || typeof event.message === 'string'));
}

/** Walk structural tokens without mistaking quoted braces, commas or keys for structure. */
function* tokens(text: string) {
  const pattern = /"(?:[^"\\]|\\[\s\S])*"|[{}[\]:,]|[^\s{}[\]:,"]+/g;
  for (const match of text.matchAll(pattern)) yield { raw: match[0], offset: match.index };
}

export interface EventListScan {
  kind?: string;
  version?: string;
  hasItems: boolean;
  firstEvent: boolean;
}

/** Works on an incomplete prefix. Full JSON validation belongs to the parser. */
export function scanEventList(text: string, onItem?: (start: number, end: number) => void): EventListScan {
  const result: EventListScan = { hasItems: false, firstEvent: false };
  let depth = 0;
  let key = '';
  let afterColon = false;
  let inItems = false;
  let itemStart = -1;
  let first = true;
  for (const { raw, offset } of tokens(text)) {
    if (depth === 0 && raw !== '{') break;
    if (depth === 1) {
      if (afterColon) {
        if (key === '"kind"') result.kind = raw.slice(1, -1);
        if (key === '"apiVersion"') result.version = raw.slice(1, -1);
        if (key === '"items"' && raw === '[') {
          result.hasItems = true;
          inItems = true;
        }
        afterColon = false;
      } else if (raw.startsWith('"')) key = raw;
      else if (raw === ':') afterColon = true;
    } else if (depth === 2 && inItems) {
      if (raw === ']') inItems = false;
      else if (raw !== ',') {
        itemStart = offset;
        if (raw !== '{' && raw !== '[') {
          onItem?.(offset, offset + raw.length);
          first = false;
          itemStart = -1;
        }
      }
    }

    if (raw === '{' || raw === '[') depth++;
    if (raw === '}' || raw === ']') depth--;

    if (depth === 2 && inItems && itemStart !== -1 && (raw === '}' || raw === ']')) {
      if (first) {
        try { result.firstEvent = isKubernetesEvent(JSON.parse(text.slice(itemStart, offset + 1))); }
        catch { /* An incomplete or malformed sample is not a first-event match. */ }
        first = false;
      }
      onItem?.(itemStart, offset + 1);
      itemStart = -1;
    }
  }
  return result;
}

export function detectKubernetesEvents(sample: string, truncated: boolean): boolean {
  const input = sample.replace(/^\uFEFF/, '');
  if (!input.trimStart().startsWith('{')) return false;
  if (!truncated) {
    try {
      const root = jsonRecord(JSON.parse(input));
      if (!root || !isEventListKind(root.kind, root.apiVersion) || !Array.isArray(root.items)) return false;
      return root.kind === 'EventList' || root.items.some(isKubernetesEvent);
    } catch { return false; }
  }
  const scan = scanEventList(input);
  return scan.hasItems && (
    scan.kind === 'EventList' && (scan.version === 'v1' || scan.version === 'events.k8s.io/v1')
    || scan.firstEvent && (scan.kind === undefined || scan.kind === 'List') && (scan.version === undefined || scan.version === 'v1')
  );
}
