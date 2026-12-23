export const WINDOWS_EVENT_XML_FORMAT = 'windows-event-xml';
export const WINDOWS_EVENT_XML_NAME = 'Windows Event Log (XML)';
export const WINDOWS_EVENT_NAMESPACE = 'http://schemas.microsoft.com/win/2004/08/events/event';
export const MAX_WINDOWS_XML_BYTES = 32 * 1024 * 1024;

export function xmlEncoding(bytes: Uint8Array): 'utf-8' | 'utf-16le' | 'utf-16be' {
  return bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
    : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : 'utf-8';
}

/** Strong, bounded signature: only the Windows event namespace and System fields. */
export function detectWindowsEventXml(content: string): boolean {
  const prefix = content.slice(0, 64 * 1024).replace(/^\uFEFF/, '').trimStart();
  const head = prefix.replace(/^<\?xml\s[^?]{0,256}\?>\s*/i, '');
  if (!/^<(?:[\w.-]+:)?Events?(?=[\s>])/.test(head)) return false;
  const system = head.indexOf('<System');
  const prefixedSystem = /<(?:[\w.-]+:)?System(?=[\s>])/.exec(head);
  const position = system >= 0 ? system : prefixedSystem?.index ?? -1;
  if (position < 0 || !head.slice(0, position).includes(WINDOWS_EVENT_NAMESPACE)) return false;
  const fields = head.slice(position, position + 8192);
  return /<(?:[\w.-]+:)?Provider(?=[\s/>])/.test(fields) &&
    /<(?:[\w.-]+:)?EventID(?=[\s>])/.test(fields);
}
