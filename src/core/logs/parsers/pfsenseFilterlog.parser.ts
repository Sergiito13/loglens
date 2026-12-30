import type { LogEntry, LogParser } from './types';
import { readSyslog } from './syslogSyntax';

export const PFSENSE_FILTERLOG_FORMAT = 'pfsense-filterlog';
export const PFSENSE_FILTERLOG_NAME = 'pfSense Filterlog';

export type FirewallAction = 'pass' | 'block' | 'reject' | 'unknown';
const MAX_PACKET_LINE = 64 * 1024;
const token = (value: string | undefined, maximum = 64) =>
  typeof value === 'string' && value.length > 0 && value.length <= maximum && /^[!-~]+$/u.test(value);
const uint = (value: string | undefined, max = Number.MAX_SAFE_INTEGER): number | null => {
  if (typeof value !== 'string' || !/^\d{1,16}$/u.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n <= max ? n : null;
};
function isIpv4(value: string) {
  const segments = value.split('.');
  return segments.length === 4 && segments.every(s => /^(?:0|[1-9]\d{0,2})$/u.test(s) && Number(s) <= 255);
}
function isIpv6(value: string) {
  if (value.length > 45 || !/^[\da-f:.]+$/iu.test(value) || !value.includes(':')) return false;
  const dot = value.lastIndexOf(':');
  if (value.includes('.')) {
    if (!isIpv4(value.slice(dot + 1))) return false;
    value = value.slice(0, dot + 1) + '0:0';
  }
  const split = value.split('::');
  if (split.length > 2) return false;
  const groups = split.flatMap(side => side === '' ? [] : side.split(':'));
  return groups.every(s => /^[0-9a-f]{1,4}$/iu.test(s)) &&
    (split.length === 2 ? groups.length < 8 : groups.length === 8);
}

interface Envelope {
  payload: string;
  sourceTime: string | null;
  timestamp: string | null;
  host: string | null;
  variant: 'RFC3164' | 'RFC5424' | 'raw';
}
const packetPrefix = /^\d{1,16},(?:\d{0,16}),[^,\r\n]*,\d{1,16}(?:,|$)/u;
// BSD exports from pfSense may omit the hostname entirely. Parse the calendar
// fields with the shared validator, then discard the temporary host.
const hostless = /^((?:<\d{1,3}>)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]\d \d{2}:\d{2}:\d{2}) (filterlog(?:\[\d+\])?: ?.*)$/u;
function readEnvelope(raw: string): Envelope | null {
  if (raw.length > MAX_PACKET_LINE || /[\r\n]/u.test(raw) || raw.includes(String.fromCharCode(0))) return null;
  const line = raw.replace(/^\uFEFF/u, '').trim();
  const hostlessMatch = hostless.exec(line);
  const sys = hostlessMatch
    ? readSyslog(hostlessMatch[1] + ' validation-host ' + hostlessMatch[2])
    : readSyslog(line);
  if (sys?.app === 'filterlog') {
    return { payload: sys.message, sourceTime: sys.sourceTimestamp, timestamp: sys.timestamp,
      host: hostlessMatch ? null : sys.host, variant: sys.variant };
  }
  // Also recognize message-only exports and strictly structured raw CSV.
  const bare = /^filterlog(?:\[\d+\])?: ?(.*)$/u.exec(line);
  const payload = bare?.[1] ?? line;
  if (packetPrefix.test(payload)) return { payload, sourceTime: null, timestamp: null, host: null, variant: 'raw' };
  return null;
}

/** Prevent a malformed packet-like filterlog line from making a predominantly
 * valid native file look like a mixture with generic Syslog. Other app
 * messages (including filterlog startup notices) remain ordinary Syslog. */
export function isPfsensePacketCandidate(raw: string): boolean {
  const envelope = readEnvelope(raw);
  return envelope !== null && packetPrefix.test(envelope.payload);
}

export function parsePfsenseFilterlogLine(raw: string, lineNumber: number): LogEntry | null {
  const envelope = readEnvelope(raw);
  if (!envelope || !packetPrefix.test(envelope.payload)) return null;
  const fields = envelope.payload.split(',');
  const [rule, subrule, anchor, tracker, iface, reason, nativeAction, direction, version] = fields;
  if (uint(rule) === null || (subrule !== '' && uint(subrule) === null) ||
    anchor.length > 128 || (anchor !== '' && !token(anchor, 128)) || uint(tracker) === null ||
    !token(iface) || !token(reason) || !/^(?:pass|block|reject|unkn\(\d{1,10}\))$/u.test(nativeAction) ||
    !/^(?:in|out|unkn\(\d{1,10}\))$/u.test(direction) || (version !== '4' && version !== '6')) return null;
  const ipVersion = Number(version);
  const protocolIndex = ipVersion === 4 ? 15 : 13;
  const protocol = fields[ipVersion === 4 ? 16 : 12]?.toLowerCase();
  const protocolId = uint(fields[protocolIndex], 255);
  const lengthIndex = ipVersion === 4 ? 17 : 14;
  const length = uint(fields[lengthIndex], 0xffff_ffff);
  const source = fields[lengthIndex + 1];
  const destination = fields[lengthIndex + 2];
  const ipCheck = ipVersion === 4 ? isIpv4 : isIpv6;
  if (length === null || !source || !destination || !ipCheck(source) || !ipCheck(destination) ||
      protocolId === null || !token(protocol, 32) || !/^[a-z0-9_.-]+$/u.test(protocol!)) return null;
  if (ipVersion === 4) {
    // TOS and ECN may be absent; TTL, ID, offset and flags are in fixed positions.
    if (!/^(?:0x[\da-f]+)?$/iu.test(fields[9]) || (fields[10]!=='' && !token(fields[10],16)) ||
        uint(fields[11],255) === null || uint(fields[12],65535) === null ||
        uint(fields[13],65535) === null || !token(fields[14])) return null;
  } else if (!/^(?:0x[\da-f]+|\d+)$/iu.test(fields[9]) || (fields[10]!=='' && !token(fields[10],32)) ||
    uint(fields[11],255) === null) return null;
  if ((protocolId === 6 && protocol !== 'tcp') || (protocolId === 17 && protocol !== 'udp') ||
      (protocolId === 1 && (ipVersion !== 4 || protocol !== 'icmp')) ||
      (protocolId === 58 && (ipVersion !== 6 || !['icmp6','icmpv6','ipv6-icmp','icmp'].includes(protocol!))) ||
      (protocol === 'tcp' && protocolId !== 6) || (protocol === 'udp' && protocolId !== 17)) return null;
  const tail = fields.slice(lengthIndex + 3);
  let sourcePort: number | null = null, destinationPort: number | null = null;
  let payloadLength: number | null = null, tcpFlags: string | null = null, icmpType: string | null = null;
  if ((protocolId === 6 || protocolId === 17) && tail.length) {
    sourcePort = uint(tail[0],65535);
    destinationPort = uint(tail[1],65535);
    payloadLength = uint(tail[2],0xffff_ffff);
    if (sourcePort === null || destinationPort === null || payloadLength === null) return null;
    if (protocolId === 6) {
      // Numeric sequence/ack fields can be empty in a native log.
      if (tail.length < 9 || !/^[SA.FRPUEW]*$/u.test(tail[3])) return null;
      tcpFlags = tail[3];
    } else if (tail.length !== 3) return null;
  } else if (protocolId === 1 || protocolId === 58) {
    if (tail.length && !token(tail[0],64)) return null;
    icmpType = tail[0] ?? null;
  }
  const action: FirewallAction = nativeAction === 'pass' || nativeAction === 'block' || nativeAction === 'reject' ? nativeAction : 'unknown';
  return { format: PFSENSE_FILTERLOG_FORMAT, lineNumber, timestamp: envelope.timestamp, raw,
    // Rule decisions are not severity levels or proof of attacks.
    level: action,
    message: action + ' ' + protocol + ' ' + iface + ' ' + direction,
    metadata: {
      action, nativeAction, rule, subrule: subrule || null, tracker, anchor: anchor || null, iface, reason, direction,
      ipVersion, protocol: protocol!, protocolId, source, destination, length, sourcePort, destinationPort, payloadLength,
      tcpFlags, icmpType, sourceTime: envelope.sourceTime, host: envelope.host, variant: envelope.variant,
    } };
}
export const pfsenseFilterlogParser: LogParser = { format: PFSENSE_FILTERLOG_FORMAT, parseLine: parsePfsenseFilterlogLine };
